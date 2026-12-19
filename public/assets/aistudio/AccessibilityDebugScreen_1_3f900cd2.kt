package com.example.voiceagent.ui.debug

import android.content.Intent
import android.provider.Settings
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.voiceagent.service.GlobalCommand
import com.example.voiceagent.service.SwipeDirection
import com.example.voiceagent.service.VoiceAccessibilityService
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Developer screen to test every accessibility function by hand.
 * Keep "Wait 3 s first" on, press a button, then switch to the app you want to test
 * (Instagram, Settings, Camera...) before the countdown ends.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun AccessibilityDebugScreen() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var log by remember { mutableStateOf("Ready.") }
    var delayFirst by remember { mutableStateOf(true) }
    var nodeId by remember { mutableStateOf("0") }
    var xText by remember { mutableStateOf("540") }
    var yText by remember { mutableStateOf("1200") }
    var typed by remember { mutableStateOf("Hello from VoiceAgent") }
    var query by remember { mutableStateOf("Search") }

    fun run(label: String, block: suspend (VoiceAccessibilityService) -> String) {
        scope.launch {
            val svc = VoiceAccessibilityService.instance
            if (svc == null) {
                log = "Service is not running. Enable it in Accessibility settings first."
                return@launch
            }
            if (delayFirst) {
                for (i in 3 downTo 1) {
                    log = "Running \"$label\" in ${i}s... switch to the target app now."
                    delay(1000)
                }
            }
            log = "$label -> " + block(svc)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Accessibility debug", style = MaterialTheme.typography.headlineSmall)

        Surface(
            tonalElevation = 2.dp,
            shape = MaterialTheme.shapes.medium,
            modifier = Modifier.fillMaxWidth()
        ) {
            Box(
                Modifier
                    .heightIn(max = 280.dp)
                    .verticalScroll(rememberScrollState())
                    .padding(12.dp)
            ) {
                Text(log, fontFamily = FontFamily.Monospace, fontSize = 12.sp)
            }
        }

        Row(verticalAlignment = Alignment.CenterVertically) {
            Switch(checked = delayFirst, onCheckedChange = { delayFirst = it })
            Text("  Wait 3 s first (time to switch apps)")
        }

        Section("Service")
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Btn("Open Accessibility settings") {
                context.startActivity(
                    Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                )
            }
            Btn("Status") {
                val enabled = VoiceAccessibilityService.isEnabled(context)
                val running = VoiceAccessibilityService.instance != null
                log = "Enabled in settings: $enabled | Running: $running"
            }
        }

        Section("Read screen")
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Btn("Dump screen tree") {
                run("getScreenTree") { svc ->
                    val json = svc.getScreenTree()
                    "package=${svc.getCurrentPackage()}\n" + json.take(6000) +
                        if (json.length > 6000) "\n...(${json.length} chars total)" else ""
                }
            }
            Btn("Current package") {
                run("getCurrentPackage") { svc -> svc.getCurrentPackage().toString() }
            }
            Btn("Wait for change (5 s)") {
                run("waitForScreenChange") { svc ->
                    if (svc.waitForScreenChange(5000)) "screen changed" else "timeout, no change"
                }
            }
        }

        Section("Tap by node id")
        OutlinedTextField(nodeId, { nodeId = it }, label = { Text("node id") }, singleLine = true)
        Btn("Tap node") {
            val id = nodeId.toIntOrNull()
            if (id == null) {
                log = "Node id must be a number."
            } else {
                run("tapNode($id)") { svc -> svc.tapNode(id).describe() }
            }
        }

        Section("Find / tap by text")
        OutlinedTextField(query, { query = it }, label = { Text("text") }, singleLine = true)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Btn("Find") {
                run("findNodeByText") { svc ->
                    svc.findNodeByText(query)?.let {
                        "id=${it.id} label=\"${it.label}\" score=${"%.2f".format(it.score)} bounds=${it.bounds}"
                    } ?: "no match"
                }
            }
            Btn("Tap text") {
                run("tapText") { svc -> svc.tapText(query).describe() }
            }
        }

        Section("Tap / long press at coordinates")
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(xText, { xText = it }, label = { Text("x") }, singleLine = true,
                modifier = Modifier.weight(1f))
            OutlinedTextField(yText, { yText = it }, label = { Text("y") }, singleLine = true,
                modifier = Modifier.weight(1f))
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Btn("Tap at x,y") {
                val x = xText.toFloatOrNull()
                val y = yText.toFloatOrNull()
                if (x == null || y == null) {
                    log = "x and y must be numbers."
                } else {
                    run("tapAt($x,$y)") { svc -> svc.tapAt(x, y).describe() }
                }
            }
            Btn("Long press at x,y") {
                val x = xText.toFloatOrNull()
                val y = yText.toFloatOrNull()
                if (x == null || y == null) {
                    log = "x and y must be numbers."
                } else {
                    run("longPress($x,$y)") { svc -> svc.longPress(x, y).describe() }
                }
            }
        }

        Section("Swipe (direction the finger moves)")
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SwipeDirection.values().forEach { dir ->
                Btn(dir.name) {
                    run("swipe(${dir.name})") { svc -> svc.swipe(dir, distanceFraction = 0.6f).describe() }
                }
            }
        }

        Section("Type text (focus a text field first)")
        OutlinedTextField(typed, { typed = it }, label = { Text("text to type") }, modifier = Modifier.fillMaxWidth())
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Btn("Type (replace)") {
                run("typeText") { svc -> svc.typeText(typed).describe() }
            }
            Btn("Type (append)") {
                run("typeText append") { svc -> svc.typeText(typed, append = true).describe() }
            }
        }

        Section("Global actions")
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            GlobalCommand.values().forEach { cmd ->
                Btn(cmd.name) {
                    run(cmd.name) { svc -> svc.performGlobal(cmd).describe() }
                }
            }
        }
    }
}

@Composable
private fun Section(title: String) {
    Text(title, style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(top = 8.dp))
}

@Composable
private fun Btn(label: String, onClick: () -> Unit) {
    Button(onClick = onClick) { Text(label) }
}
