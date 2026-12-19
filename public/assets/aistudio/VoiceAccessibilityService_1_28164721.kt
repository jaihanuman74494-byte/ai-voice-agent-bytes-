package com.example.voiceagent.service

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ComponentName
import android.content.Context
import android.graphics.Path
import android.graphics.Rect
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.provider.Settings
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import kotlinx.coroutines.delay
import kotlinx.coroutines.suspendCancellableCoroutine
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.atomic.AtomicLong
import kotlin.coroutines.resume
import kotlin.math.max
import kotlin.math.min

/** Result of every action so the agent loop can report success or failure back to the LLM. */
sealed class ActionResult {
    data class Success(val message: String = "ok") : ActionResult()
    data class Failure(val reason: String) : ActionResult()

    val isSuccess: Boolean get() = this is Success

    fun describe(): String = when (this) {
        is Success -> "OK: $message"
        is Failure -> "FAILED: $reason"
    }
}

/** Direction the FINGER moves. UP = finger moves up = content moves up (next reel, scroll down a list). */
enum class SwipeDirection { UP, DOWN, LEFT, RIGHT }

enum class GlobalCommand {
    BACK, HOME, RECENTS, NOTIFICATIONS, QUICK_SETTINGS, LOCK_SCREEN, POWER_DIALOG, TAKE_SCREENSHOT
}

data class NodeMatch(val id: Int, val label: String, val score: Float, val bounds: Rect)

/**
 * Lets the app read the screen of other apps and perform taps, swipes, typing and global actions.
 *
 * IMPORTANT: call these methods from the main thread (e.g. a coroutine launched on Dispatchers.Main).
 * Node ids returned by [getScreenTree] are only valid until the next call to [getScreenTree]
 * or [findNodeByText], so always read the screen again after the UI changes.
 */
class VoiceAccessibilityService : AccessibilityService() {

    private class SnapNode(val node: AccessibilityNodeInfo, val label: String, val bounds: Rect)

    private val snapshot = HashMap<Int, SnapNode>()

    /** Incremented on every window/content change event; used by [waitForScreenChange]. */
    val changeVersion = AtomicLong(0)

    @Volatile
    var lastPackage: String? = null
        private set

    // ---------------------------------------------------------------- lifecycle

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        event ?: return
        when (event.eventType) {
            AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED,
            AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED,
            AccessibilityEvent.TYPE_VIEW_SCROLLED -> {
                event.packageName?.toString()?.let { lastPackage = it }
                changeVersion.incrementAndGet()
            }
        }
    }

    override fun onInterrupt() {
        // Nothing to clean up; required override.
    }

    override fun onUnbind(intent: android.content.Intent?): Boolean {
        snapshot.clear()
        if (instance === this) instance = null
        return super.onUnbind(intent)
    }

    override fun onDestroy() {
        snapshot.clear()
        if (instance === this) instance = null
        super.onDestroy()
    }

    // ---------------------------------------------------------------- 1. read the screen

    /**
     * Returns a compact JSON description of the visible screen:
     * { "package": "...", "screen": [w,h], "truncated": false, "nodes": [ {id, text, desc, cls, res, bounds, click, scroll, edit, ...} ] }
     * Only visible, "interesting" nodes are included (clickable, scrollable, editable, or with text).
     * Password fields are reported as "[hidden]" and their content is never read.
     */
    fun getScreenTree(maxNodes: Int = 150): String {
        val root = rootInActiveWindow
            ?: return JSONObject().put("error", "no_active_window").toString()

        snapshot.clear()
        val nodes = JSONArray()
        var counter = 0
        var truncated = false

        fun walk(node: AccessibilityNodeInfo, depth: Int) {
            if (depth > MAX_DEPTH) return
            if (counter >= maxNodes) {
                truncated = true
                return
            }
            if (!node.isVisibleToUser) return

            val hidden = node.isPassword
            val text = if (hidden) "[hidden]" else node.text?.toString()?.take(MAX_TEXT)
            val desc = if (hidden) null else node.contentDescription?.toString()?.take(MAX_TEXT)
            val interesting = node.isClickable || node.isScrollable || node.isEditable ||
                node.isCheckable || !text.isNullOrBlank() || !desc.isNullOrBlank()

            if (interesting) {
                val id = counter++
                val bounds = Rect().also { node.getBoundsInScreen(it) }
                val label = listOfNotNull(text, desc).joinToString(" ").trim()
                snapshot[id] = SnapNode(node, label, bounds)

                nodes.put(JSONObject().apply {
                    put("id", id)
                    if (!text.isNullOrBlank()) put("text", text)
                    if (!desc.isNullOrBlank()) put("desc", desc)
                    node.className?.toString()?.substringAfterLast('.')?.let { put("cls", it) }
                    node.viewIdResourceName?.substringAfterLast('/')?.let { put("res", it) }
                    put("bounds", JSONArray(listOf(bounds.left, bounds.top, bounds.right, bounds.bottom)))
                    if (node.isClickable) put("click", true)
                    if (node.isScrollable) put("scroll", true)
                    if (node.isEditable) put("edit", true)
                    if (node.isCheckable) put("checked", node.isChecked)
                    if (node.isFocused) put("focused", true)
                })
            }

            for (i in 0 until node.childCount) {
                val child = node.getChild(i) ?: continue
                walk(child, depth + 1)
            }
        }

        walk(root, 0)

        val metrics = resources.displayMetrics
        return JSONObject().apply {
            put("package", root.packageName?.toString() ?: "")
            put("screen", JSONArray(listOf(metrics.widthPixels, metrics.heightPixels)))
            put("truncated", truncated)
            put("nodes", nodes)
        }.toString()
    }

    /** Package name of the app currently in front, or null if unknown. */
    fun getCurrentPackage(): String? = rootInActiveWindow?.packageName?.toString() ?: lastPackage

    // ---------------------------------------------------------------- 2. tap / long press

    /** Taps a node by the id from the most recent [getScreenTree] call. */
    suspend fun tapNode(id: Int): ActionResult {
        val snap = snapshot[id]
            ?: return ActionResult.Failure("Unknown node id $id. Call getScreenTree() first.")
        val node = snap.node
        if (!node.refresh()) return ActionResult.Failure("Node $id is no longer on screen.")

        // Walk up to the nearest clickable ancestor (labels are often inside a clickable container).
        var target: AccessibilityNodeInfo? = node
        var hops = 0
        while (target != null && !target.isClickable && hops < MAX_PARENT_HOPS) {
            target = target.parent
            hops++
        }
        if (target != null && target.isClickable && target.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
            return ActionResult.Success("clicked node $id")
        }

        // Fall back to a real touch at the node's centre.
        val r = Rect().also { node.getBoundsInScreen(it) }
        return tapAt(r.exactCenterX(), r.exactCenterY())
    }

    /** Finds a node by text (fuzzy by default) and taps it. */
    suspend fun tapText(text: String, fuzzy: Boolean = true): ActionResult {
        val match = findNodeByText(text, fuzzy = fuzzy)
            ?: return ActionResult.Failure("No element matching \"$text\" on screen.")
        return tapNode(match.id)
    }

    suspend fun tapAt(x: Float, y: Float, durationMs: Long = 60L): ActionResult {
        if (!insideScreen(x, y)) return ActionResult.Failure("Point ($x, $y) is outside the screen.")
        val path = Path().apply { moveTo(x, y) }
        return dispatch(buildGesture(path, durationMs))
    }

    suspend fun longPress(x: Float, y: Float, durationMs: Long = 800L): ActionResult {
        if (!insideScreen(x, y)) return ActionResult.Failure("Point ($x, $y) is outside the screen.")
        val path = Path().apply { moveTo(x, y) }
        return dispatch(buildGesture(path, durationMs))
    }

    // ---------------------------------------------------------------- 3. swipe / scroll

    /**
     * Swipes from the middle of the screen. [distanceFraction] is the share of the screen size to travel
     * (0.6 is good for reels, 0.4 for lists).
     */
    suspend fun swipe(
        direction: SwipeDirection,
        distanceFraction: Float = 0.5f,
        durationMs: Long = 300L
    ): ActionResult {
        val m = resources.displayMetrics
        val w = m.widthPixels.toFloat()
        val h = m.heightPixels.toFloat()
        val cx = w / 2f
        val cy = h / 2f
        val dx = w * distanceFraction.coerceIn(0.05f, 0.9f) / 2f
        val dy = h * distanceFraction.coerceIn(0.05f, 0.9f) / 2f

        val (sx, sy, ex, ey) = when (direction) {
            SwipeDirection.UP -> listOf(cx, cy + dy, cx, cy - dy)
            SwipeDirection.DOWN -> listOf(cx, cy - dy, cx, cy + dy)
            SwipeDirection.LEFT -> listOf(cx + dx, cy, cx - dx, cy)
            SwipeDirection.RIGHT -> listOf(cx - dx, cy, cx + dx, cy)
        }
        val path = Path().apply {
            moveTo(sx, sy)
            lineTo(ex, ey)
        }
        return dispatch(buildGesture(path, durationMs))
    }

    // ---------------------------------------------------------------- 4. typing

    /**
     * Types into the focused input field (or the first visible editable field).
     * Refuses to type into password fields.
     * If ACTION_SET_TEXT is rejected by the app, falls back to the clipboard (this overwrites the user's clipboard).
     */
    fun typeText(text: String, append: Boolean = false): ActionResult {
        val root = rootInActiveWindow ?: return ActionResult.Failure("No active window.")
        val target = root.findFocus(AccessibilityNodeInfo.FOCUS_INPUT)?.takeIf { it.isEditable }
            ?: findFirstEditable(root)
            ?: return ActionResult.Failure("No editable text field found.")

        if (target.isPassword) return ActionResult.Failure("Refusing to type into a password field.")

        val current = if (target.isShowingHintText) "" else target.text?.toString().orEmpty()
        val newText = if (append) current + text else text

        val args = Bundle().apply {
            putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, newText)
        }
        if (target.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)) {
            return ActionResult.Success("typed ${text.length} characters")
        }

        // Fallback: paste via clipboard.
        val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        cm.setPrimaryClip(ClipData.newPlainText("voiceagent", text))
        target.performAction(AccessibilityNodeInfo.ACTION_FOCUS)
        return if (target.performAction(AccessibilityNodeInfo.ACTION_PASTE)) {
            ActionResult.Success("pasted ${text.length} characters")
        } else {
            ActionResult.Failure("The field rejected the text.")
        }
    }

    // ---------------------------------------------------------------- 5. global actions

    fun performGlobal(command: GlobalCommand): ActionResult {
        val action = when (command) {
            GlobalCommand.BACK -> GLOBAL_ACTION_BACK
            GlobalCommand.HOME -> GLOBAL_ACTION_HOME
            GlobalCommand.RECENTS -> GLOBAL_ACTION_RECENTS
            GlobalCommand.NOTIFICATIONS -> GLOBAL_ACTION_NOTIFICATIONS
            GlobalCommand.QUICK_SETTINGS -> GLOBAL_ACTION_QUICK_SETTINGS
            GlobalCommand.POWER_DIALOG -> GLOBAL_ACTION_POWER_DIALOG
            GlobalCommand.LOCK_SCREEN -> {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P)
                    return ActionResult.Failure("Lock screen needs Android 9+.")
                GLOBAL_ACTION_LOCK_SCREEN
            }
            GlobalCommand.TAKE_SCREENSHOT -> {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P)
                    return ActionResult.Failure("Screenshot action needs Android 9+.")
                GLOBAL_ACTION_TAKE_SCREENSHOT
            }
        }
        return if (performGlobalAction(action)) {
            ActionResult.Success(command.name.lowercase())
        } else {
            ActionResult.Failure("System refused ${command.name.lowercase()}.")
        }
    }

    // ---------------------------------------------------------------- 6. find by text

    /**
     * Rebuilds the screen snapshot and returns the best matching element, or null.
     * Matching: exact > contains > similar word (typo tolerant). [minScore] is 0..1.
     * The returned id is valid for [tapNode] until the next snapshot.
     */
    fun findNodeByText(query: String, minScore: Float = 0.6f, fuzzy: Boolean = true): NodeMatch? {
        getScreenTree(maxNodes = 300)
        var best: NodeMatch? = null
        for ((id, snap) in snapshot) {
            if (snap.label.isBlank()) continue
            val score = if (fuzzy) {
                similarity(query, snap.label)
            } else if (snap.label.contains(query, ignoreCase = true)) 1f else 0f
            if (score >= minScore && (best == null || score > best.score)) {
                best = NodeMatch(id, snap.label, score, snap.bounds)
            }
        }
        return best
    }

    // ---------------------------------------------------------------- 7. wait for screen change

    /**
     * Waits until the screen changes (window or content event), then until it has been quiet for [settleMs].
     * Returns false if nothing changed within [timeoutMs].
     * Pass [since] (a value of [changeVersion] read BEFORE your action) to avoid missing fast changes.
     */
    suspend fun waitForScreenChange(
        timeoutMs: Long = 3000L,
        settleMs: Long = 250L,
        since: Long = changeVersion.get()
    ): Boolean {
        val deadline = SystemClock.uptimeMillis() + timeoutMs
        while (changeVersion.get() == since) {
            if (SystemClock.uptimeMillis() >= deadline) return false
            delay(POLL_MS)
        }
        var last = changeVersion.get()
        var quietSince = SystemClock.uptimeMillis()
        while (SystemClock.uptimeMillis() < deadline) {
            delay(POLL_MS)
            val now = changeVersion.get()
            if (now != last) {
                last = now
                quietSince = SystemClock.uptimeMillis()
            } else if (SystemClock.uptimeMillis() - quietSince >= settleMs) {
                break
            }
        }
        return true
    }

    /** Runs [action] and then waits for the screen to react. Handy inside the agent loop. */
    suspend fun actAndWait(timeoutMs: Long = 3000L, action: suspend () -> ActionResult): ActionResult {
        val before = changeVersion.get()
        val result = action()
        if (result.isSuccess) waitForScreenChange(timeoutMs, since = before)
        return result
    }

    // ---------------------------------------------------------------- helpers

    private fun insideScreen(x: Float, y: Float): Boolean {
        val m = resources.displayMetrics
        return x in 0f..m.widthPixels.toFloat() && y in 0f..m.heightPixels.toFloat()
    }

    private fun buildGesture(path: Path, durationMs: Long): GestureDescription =
        GestureDescription.Builder()
            .addStroke(GestureDescription.StrokeDescription(path, 0, durationMs.coerceAtLeast(1)))
            .build()

    private suspend fun dispatch(gesture: GestureDescription): ActionResult =
        suspendCancellableCoroutine { cont ->
            val accepted = dispatchGesture(gesture, object : GestureResultCallback() {
                override fun onCompleted(gestureDescription: GestureDescription?) {
                    if (cont.isActive) cont.resume(ActionResult.Success("gesture done"))
                }

                override fun onCancelled(gestureDescription: GestureDescription?) {
                    if (cont.isActive) cont.resume(ActionResult.Failure("Gesture was cancelled."))
                }
            }, null)
            if (!accepted && cont.isActive) {
                cont.resume(ActionResult.Failure("System rejected the gesture."))
            }
        }

    private fun findFirstEditable(node: AccessibilityNodeInfo, depth: Int = 0): AccessibilityNodeInfo? {
        if (depth > MAX_DEPTH) return null
        if (node.isEditable && node.isVisibleToUser) return node
        for (i in 0 until node.childCount) {
            val child = node.getChild(i) ?: continue
            findFirstEditable(child, depth + 1)?.let { return it }
        }
        return null
    }

    private fun similarity(query: String, label: String): Float {
        val q = query.trim().lowercase()
        val l = label.trim().lowercase()
        if (q.isEmpty() || l.isEmpty()) return 0f
        if (q == l) return 1f
        if (l.contains(q)) return 0.9f - min(0.2f, (l.length - q.length) / 200f)
        if (q.contains(l) && l.length >= 3) return 0.7f

        var best = 1f - levenshtein(q, l).toFloat() / max(q.length, l.length)
        // Typo tolerance against single words of the label ("whatsap" vs "WhatsApp Business").
        for (word in l.split(' ', '\n', ',')) {
            if (word.length < 2) continue
            val s = (1f - levenshtein(q, word).toFloat() / max(q.length, word.length)) * 0.95f
            if (s > best) best = s
        }
        return best.coerceIn(0f, 1f)
    }

    private fun levenshtein(a: String, b: String): Int {
        if (a == b) return 0
        var prev = IntArray(b.length + 1) { it }
        var curr = IntArray(b.length + 1)
        for (i in 1..a.length) {
            curr[0] = i
            for (j in 1..b.length) {
                val cost = if (a[i - 1] == b[j - 1]) 0 else 1
                curr[j] = min(min(curr[j - 1] + 1, prev[j] + 1), prev[j - 1] + cost)
            }
            val tmp = prev
            prev = curr
            curr = tmp
        }
        return prev[b.length]
    }

    companion object {
        /** The running service, or null if the user has not enabled it (or the system stopped it). */
        @Volatile
        var instance: VoiceAccessibilityService? = null
            private set

        private const val MAX_DEPTH = 30
        private const val MAX_TEXT = 120
        private const val MAX_PARENT_HOPS = 5
        private const val POLL_MS = 50L

        /** True if the user has switched this service on in system Accessibility settings. */
        fun isEnabled(context: Context): Boolean {
            val enabled = Settings.Secure.getString(
                context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
            ) ?: return false
            val component = ComponentName(context, VoiceAccessibilityService::class.java)
            return enabled.split(':').any {
                it.equals(component.flattenToString(), ignoreCase = true) ||
                    it.equals(component.flattenToShortString(), ignoreCase = true)
            }
        }
    }
}
