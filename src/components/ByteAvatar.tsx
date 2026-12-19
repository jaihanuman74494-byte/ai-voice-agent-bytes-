import React, { useId } from 'react';

export type ByteState =
  | 'standby'
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'coding'
  | 'confirm';

export interface ByteAvatarProps {
  state: ByteState;
  className?: string;
  showPedestal?: boolean;
  ariaLabel?: string;
}

const DEFAULT_LABELS: Record<ByteState, string> = {
  standby: 'Byte is sleeping in standby mode behind a laptop',
  idle: 'Byte is awake and ready behind a laptop',
  listening: 'Byte is listening with pulsing headphones and sound waves',
  thinking: 'Byte is thinking with a glowing spinning antenna',
  speaking: 'Byte is speaking with an animated audio waveform mouth',
  coding: 'Byte is tilted toward its laptop coding with screen reflections',
  confirm: 'Byte is asking for permission with an amber warning glow',
};

export function ByteAvatar({
  state,
  className = 'w-[290px] sm:w-[340px] h-auto',
  showPedestal = true,
  ariaLabel,
}: ByteAvatarProps) {
  const uid = useId().replace(/:/g, '');
  const id = (name: string) => `byte-${uid}-${name}`;

  const isConfirm = state === 'confirm';
  const isStandby = state === 'standby';
  const isListening = state === 'listening';
  const isThinking = state === 'thinking';
  const isSpeaking = state === 'speaking';
  const isCoding = state === 'coding';
  const isIdle = state === 'idle';

  const primaryAccent = isConfirm ? '#f59e0b' : '#22d3ee';
  const secondaryAccent = isConfirm ? '#fbbf24' : '#67e8f9';
  const deepAccent = isConfirm ? '#b45309' : '#0891b2';
  const haloColor = isConfirm
    ? '#f59e0b'
    : isThinking
      ? '#a855f7'
      : isStandby
        ? '#a855f7'
        : '#22d3ee';

  const characterClass = isStandby
    ? 'byte-state-standby'
    : isCoding
      ? 'byte-state-coding'
      : isListening
        ? 'byte-state-listening'
        : isThinking
          ? 'byte-state-thinking'
          : isConfirm
            ? 'byte-state-confirm'
            : 'byte-state-idle';

  return (
    <svg
      viewBox={showPedestal ? '0 0 360 225' : '50 10 260 198'}
      className={`select-none ${className}`}
      role="img"
      aria-label={ariaLabel ?? DEFAULT_LABELS[state]}
      data-byte-state={state}
    >
      <defs>
        {/* Robot body lavender-white 3D shading */}
        <radialGradient id={id('headGrad')} cx="40%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="52%" stopColor="#ece9fc" />
          <stop offset="86%" stopColor="#cbc4ee" />
          <stop offset="100%" stopColor="#a79fd4" />
        </radialGradient>

        <linearGradient id={id('bodyGrad')} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f5f3ff" />
          <stop offset="65%" stopColor="#d8d2f4" />
          <stop offset="100%" stopColor="#b2a9dc" />
        </linearGradient>

        {/* Dark slate visor */}
        <linearGradient id={id('visorGrad')} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#0f1528" />
          <stop offset="60%" stopColor="#141c33" />
          <stop offset="100%" stopColor="#0b1020" />
        </linearGradient>

        {/* Accent pad gradient (cyan or amber in confirm) */}
        <linearGradient id={id('padGrad')} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={secondaryAccent} />
          <stop offset="55%" stopColor={primaryAccent} />
          <stop offset="100%" stopColor={deepAccent} />
        </linearGradient>

        {/* Laptop chassis */}
        <linearGradient id={id('laptopLidGrad')} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#262f47" />
          <stop offset="18%" stopColor="#1b2236" />
          <stop offset="100%" stopColor="#0f1424" />
        </linearGradient>

        <linearGradient id={id('laptopBaseGrad')} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#1e293b" />
          <stop offset="50%" stopColor="#334155" />
          <stop offset="100%" stopColor="#1e293b" />
        </linearGradient>

        {/* Pedestal surface glow */}
        <linearGradient id={id('pedestalRimGrad')} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={isConfirm ? '#f59e0b' : '#38bdf8'} stopOpacity="0.18" />
          <stop offset="50%" stopColor={primaryAccent} stopOpacity="0.72" />
          <stop offset="100%" stopColor={isConfirm ? '#fbbf24' : '#a855f7'} stopOpacity="0.28" />
        </linearGradient>

        {/* Rosy cheek radial */}
        <radialGradient id={id('cheekGrad')} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={isConfirm ? '#fbbf24' : '#f472b6'} stopOpacity="0.58" />
          <stop offset="100%" stopColor={isConfirm ? '#fbbf24' : '#f472b6'} stopOpacity="0" />
        </radialGradient>

        {/* Coding screen flicker reflection on visor */}
        <linearGradient id={id('codingReflect')} x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.46" />
          <stop offset="50%" stopColor="#a855f7" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.06" />
        </linearGradient>

        {/* Glow filters */}
        <filter id={id('softGlow')} x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="3.4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>

        <filter id={id('eyeGlow')} x="-80%" y="-80%" width="260%" height="260%">
          <feGaussianBlur stdDeviation="2.4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>

        <clipPath id={id('visorClip')}>
          <rect x="136" y="76" width="88" height="56" rx="24" />
        </clipPath>
      </defs>

      {/* Listening circular sound-wave rings behind the robot */}
      {isListening && (
        <g aria-hidden="true" className="byte-sound-rings">
          <circle
            cx="180"
            cy="104"
            r="68"
            fill="none"
            stroke="#22d3ee"
            strokeWidth="2"
            className="byte-wave-ring byte-wave-ring-1"
          />
          <circle
            cx="180"
            cy="104"
            r="68"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="1.6"
            className="byte-wave-ring byte-wave-ring-2"
          />
          <circle
            cx="180"
            cy="104"
            r="68"
            fill="none"
            stroke="#a855f7"
            strokeWidth="1.4"
            className="byte-wave-ring byte-wave-ring-3"
          />
        </g>
      )}

      {/* Ground glow ellipse beneath Byte */}
      <ellipse
        cx="180"
        cy="194"
        rx="116"
        ry="16"
        fill={haloColor}
        opacity={isStandby ? '0.11' : isConfirm ? '0.28' : '0.22'}
        className={isConfirm ? 'byte-confirm-pulse' : ''}
      />

      {/* Rounded Pedestal Platform ("BYTE-CPU • 9000") */}
      {showPedestal && (
        <g>
          <ellipse
            cx="180"
            cy="198"
            rx="118"
            ry="18"
            fill="#121629"
            stroke={`url(#${id('pedestalRimGrad')})`}
            strokeWidth={isConfirm ? '2' : '1.5'}
            className={isConfirm ? 'byte-confirm-border-pulse' : ''}
          />
          <path
            d="M 62 198 V 206 C 62 216 115 222 180 222 C 245 222 298 216 298 206 V 198"
            fill="#0b0e1c"
            stroke={primaryAccent}
            strokeOpacity="0.24"
            strokeWidth="1"
          />
          <text
            x="180"
            y="214"
            textAnchor="middle"
            fill={isConfirm ? '#fbbf24' : '#64748b'}
            fontSize="9"
            fontFamily="'JetBrains Mono', monospace"
            letterSpacing="2.2"
            fontWeight="500"
          >
            BYTE-CPU • 9000
          </text>
        </g>
      )}

      {/* Animated Floating Z z z symbols (standby only) */}
      {isStandby && (
        <g aria-hidden="true">
          <text
            x="228"
            y="58"
            fill="#a5f3fc"
            fontFamily="'Outfit', sans-serif"
            fontWeight="700"
            fontSize="16"
            className="byte-zzz byte-zzz-1"
          >
            z
          </text>
          <text
            x="244"
            y="44"
            fill="#67e8f9"
            fontFamily="'Outfit', sans-serif"
            fontWeight="700"
            fontSize="20"
            className="byte-zzz byte-zzz-2"
          >
            z
          </text>
          <text
            x="263"
            y="28"
            fill="#c084fc"
            fontFamily="'Outfit', sans-serif"
            fontWeight="700"
            fontSize="25"
            className="byte-zzz byte-zzz-3"
          >
            Z
          </text>
        </g>
      )}

      {/* Byte Character Group */}
      <g className={characterClass}>
        {/* Soft ambient glow behind robot head */}
        <ellipse
          cx="180"
          cy="108"
          rx="68"
          ry="54"
          fill={haloColor}
          opacity={isStandby ? '0.09' : isConfirm ? '0.26' : '0.18'}
          filter={`url(#${id('softGlow')})`}
        />

        {/* Antenna stem & glowing orb */}
        <g>
          <line
            x1="180"
            y1="56"
            x2="180"
            y2="34"
            stroke="#cbd5e1"
            strokeWidth="4"
            strokeLinecap="round"
          />

          {/* Orbiting thinking ring */}
          {isThinking && (
            <g className="byte-antenna-orbit">
              <ellipse
                cx="180"
                cy="28"
                rx="15"
                ry="5.5"
                fill="none"
                stroke="#a855f7"
                strokeWidth="1.6"
                strokeDasharray="16 10"
              />
              <circle cx="195" cy="28" r="2.6" fill="#22d3ee" />
            </g>
          )}

          {/* Confirm / Listening pulsing antenna halo */}
          {(isConfirm || isListening || isThinking) && (
            <circle
              cx="180"
              cy="28"
              r="11"
              fill={primaryAccent}
              opacity={isConfirm ? '0.45' : '0.28'}
              className="byte-antenna-wake-ring"
            />
          )}

          {/* Antenna orb tip */}
          <circle
            cx="180"
            cy="28"
            r="7"
            fill={isStandby ? '#334155' : `url(#${id('padGrad')})`}
            opacity={isStandby ? '0.72' : '1'}
            filter={isStandby ? undefined : `url(#${id('softGlow')})`}
            className={
              isThinking || isConfirm || isListening ? 'byte-antenna-pulse' : ''
            }
          />
          {!isStandby && (
            <circle cx="177.5" cy="25.5" r="2" fill="#ffffff" opacity="0.88" />
          )}
        </g>

        {/* Headphone arc band */}
        <path
          d="M 122 104 C 122 50, 238 50, 238 104"
          fill="none"
          stroke="#334155"
          strokeWidth="9"
          strokeLinecap="round"
        />
        <path
          d="M 125 98 C 127 54, 233 54, 235 98"
          fill="none"
          stroke={secondaryAccent}
          strokeOpacity={isStandby ? '0.25' : '0.58'}
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Left & Right Glowing Ear-pads / Headphones */}
        <g
          filter={`url(#${id('softGlow')})`}
          className={isListening ? 'byte-earpad-pulse' : ''}
        >
          <rect x="108" y="88" width="18" height="36" rx="9" fill="#1e293b" />
          <rect
            x="111"
            y="93"
            width="10"
            height="26"
            rx="5"
            fill={`url(#${id('padGrad')})`}
            opacity={isStandby ? '0.68' : '1'}
          />
          <rect x="234" y="88" width="18" height="36" rx="9" fill="#1e293b" />
          <rect
            x="239"
            y="93"
            width="10"
            height="26"
            rx="5"
            fill={`url(#${id('padGrad')})`}
            opacity={isStandby ? '0.68' : '1'}
          />
        </g>

        {/* Robot Torso behind laptop */}
        <rect
          x="140"
          y="138"
          width="80"
          height="52"
          rx="26"
          fill={`url(#${id('bodyGrad')})`}
        />

        {/* Head group (slight tilt toward laptop in coding mode) */}
        <g className={isCoding ? 'byte-head-coding' : ''}>
          {/* Cute rounded Robot Head */}
          <rect
            x="122"
            y="58"
            width="116"
            height="90"
            rx="42"
            fill={`url(#${id('headGrad')})`}
            stroke={isConfirm ? '#f59e0b' : 'transparent'}
            strokeWidth={isConfirm ? '2.4' : '0'}
            className={isConfirm ? 'byte-confirm-border-pulse' : ''}
          />

          {/* Top specular sheen on head */}
          <ellipse cx="166" cy="69" rx="28" ry="6.5" fill="#ffffff" opacity="0.72" />

          {/* Face Visor Panel */}
          <rect
            x="136"
            y="76"
            width="88"
            height="56"
            rx="24"
            fill={`url(#${id('visorGrad')})`}
            stroke={isConfirm ? '#fbbf24' : '#334155'}
            strokeWidth={isConfirm ? '2.2' : '1.5'}
            className={isConfirm ? 'byte-confirm-border-pulse' : ''}
          />

          {/* Coding reflection flickering from laptop onto visor */}
          {isCoding && (
            <g clipPath={`url(#${id('visorClip')})`}>
              <rect
                x="136"
                y="96"
                width="88"
                height="38"
                fill={`url(#${id('codingReflect')})`}
                className="byte-coding-flicker"
              />
              {/* Tiny scrolling code glare streaks */}
              <rect
                x="146"
                y="112"
                width="26"
                height="2.2"
                rx="1"
                fill="#67e8f9"
                opacity="0.32"
                className="byte-coding-glare"
              />
              <rect
                x="178"
                y="116"
                width="22"
                height="2.2"
                rx="1"
                fill="#c084fc"
                opacity="0.3"
                className="byte-coding-glare-2"
              />
            </g>
          )}

          {/* Subtle visor glass reflection */}
          <path
            d="M 148 84 Q 178 78 206 84"
            fill="none"
            stroke="#94a3b8"
            strokeOpacity="0.22"
            strokeWidth="2.5"
            strokeLinecap="round"
          />

          {/* Rosy Cheeks */}
          <ellipse cx="151" cy="116" rx="9.5" ry="5.5" fill={`url(#${id('cheekGrad')})`} />
          <ellipse cx="209" cy="116" rx="9.5" ry="5.5" fill={`url(#${id('cheekGrad')})`} />

          {/* Eyes + Mouth Expressions */}
          <g filter={`url(#${id('eyeGlow')})`}>
            {isStandby && (
              <g>
                {/* Sleeping closed cyan slit eyes */}
                <path
                  d="M 150 104 Q 160 108 170 104"
                  fill="none"
                  stroke="#22d3ee"
                  strokeWidth="3.6"
                  strokeLinecap="round"
                />
                <path
                  d="M 190 104 Q 200 108 210 104"
                  fill="none"
                  stroke="#22d3ee"
                  strokeWidth="3.6"
                  strokeLinecap="round"
                />
                {/* Quiet mouth */}
                <path
                  d="M 176 117 Q 180 119 184 117"
                  fill="none"
                  stroke="#38bdf8"
                  strokeOpacity="0.5"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </g>
            )}

            {(isIdle || isListening || isSpeaking || isCoding || isConfirm) && (
              <g className={isIdle ? 'byte-eyes-blink' : ''}>
                {/* Left rounded glowing eye */}
                <circle
                  cx="160"
                  cy={isCoding ? '105' : '102'}
                  r={isListening ? '9.8' : isCoding ? '8.2' : '8.8'}
                  fill={primaryAccent}
                />
                <circle
                  cx="157"
                  cy={isCoding ? '102.5' : '99'}
                  r="2.8"
                  fill="#ffffff"
                />
                <circle
                  cx="163"
                  cy={isCoding ? '108' : '105'}
                  r="1.3"
                  fill="#ffffff"
                  opacity="0.7"
                />

                {/* Right rounded glowing eye */}
                <circle
                  cx="200"
                  cy={isCoding ? '105' : '102'}
                  r={isListening ? '9.8' : isCoding ? '8.2' : '8.8'}
                  fill={primaryAccent}
                />
                <circle
                  cx="197"
                  cy={isCoding ? '102.5' : '99'}
                  r="2.8"
                  fill="#ffffff"
                />
                <circle
                  cx="203"
                  cy={isCoding ? '108' : '105'}
                  r="1.3"
                  fill="#ffffff"
                  opacity="0.7"
                />
              </g>
            )}

            {isThinking && (
              <g className="byte-eyes-shimmer">
                {/* Thinking rounded capsule eyes with horizontal shimmer */}
                <rect x="150" y="96" width="20" height="12" rx="6" fill="#22d3ee" opacity="0.88" />
                <rect x="190" y="96" width="20" height="12" rx="6" fill="#22d3ee" opacity="0.88" />
                <rect
                  x="152"
                  y="98"
                  width="6"
                  height="8"
                  rx="3"
                  fill="#e0f2fe"
                  className="byte-shimmer-dot"
                />
                <rect
                  x="192"
                  y="98"
                  width="6"
                  height="8"
                  rx="3"
                  fill="#e0f2fe"
                  className="byte-shimmer-dot"
                />
                {/* Thinking flat dot mouth */}
                <circle cx="176" cy="119" r="1.8" fill="#a855f7" />
                <circle cx="180" cy="119" r="1.8" fill="#38bdf8" />
                <circle cx="184" cy="119" r="1.8" fill="#22d3ee" />
              </g>
            )}

            {/* Mouth states */}
            {isSpeaking ? (
              <g aria-hidden="true">
                {[
                  { x: 168, cls: 'byte-eq-1' },
                  { x: 174, cls: 'byte-eq-2' },
                  { x: 180, cls: 'byte-eq-3' },
                  { x: 186, cls: 'byte-eq-4' },
                  { x: 192, cls: 'byte-eq-5' },
                ].map((bar) => (
                  <rect
                    key={bar.x}
                    x={bar.x - 1.6}
                    y="112"
                    width="3.2"
                    height="12"
                    rx="1.6"
                    fill="#67e8f9"
                    className={`byte-eq-bar ${bar.cls}`}
                  />
                ))}
              </g>
            ) : isConfirm ? (
              /* Attentive "are you sure?" rounded o/line mouth */
              <rect x="174" y="116" width="12" height="4.5" rx="2.25" fill="#fbbf24" />
            ) : isIdle || isListening ? (
              /* Cheerful smile */
              <path
                d="M 173 116 Q 180 123 187 116"
                fill="none"
                stroke="#67e8f9"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
            ) : isCoding ? (
              /* Focused small grin */
              <path
                d="M 175 118 Q 180 121 185 118"
                fill="none"
                stroke="#67e8f9"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            ) : null}
          </g>
        </g>

        {/* Dark Slate Laptop in front of Byte */}
        <g>
          {/* Screen bounce glow behind lid */}
          <rect
            x="116"
            y="138"
            width="128"
            height="12"
            rx="6"
            fill={isCoding ? '#22d3ee' : primaryAccent}
            opacity={isStandby ? '0.1' : isCoding ? '0.42' : '0.22'}
            filter={`url(#${id('softGlow')})`}
            className={isCoding ? 'byte-coding-flicker' : ''}
          />

          {/* Laptop lid back */}
          <rect
            x="114"
            y="141"
            width="132"
            height="52"
            rx="9"
            fill={`url(#${id('laptopLidGrad')})`}
            stroke={isConfirm ? '#f59e0b' : '#3b4766'}
            strokeOpacity={isConfirm ? '0.72' : '1'}
            strokeWidth="1.25"
          />

          {/* Top metallic bevel highlight */}
          <line
            x1="126"
            y1="142.5"
            x2="234"
            y2="142.5"
            stroke="#64748b"
            strokeOpacity="0.45"
            strokeWidth="1"
            strokeLinecap="round"
          />

          {/* Glowing B logo on the back of the laptop */}
          <g filter={`url(#${id('softGlow')})`}>
            <text
              x="180"
              y="175"
              textAnchor="middle"
              fill={isConfirm ? '#fbbf24' : '#22d3ee'}
              fontFamily="'Outfit', sans-serif"
              fontWeight="700"
              fontSize="24"
              opacity={isStandby ? '0.86' : '1'}
            >
              B
            </text>
          </g>

          {/* Little rounded hands gripping the laptop sides */}
          <ellipse
            cx="115"
            cy="162"
            rx="10"
            ry="7.5"
            fill={`url(#${id('bodyGrad')})`}
            className={isCoding ? 'byte-hand-type-l' : ''}
          />
          <ellipse
            cx="245"
            cy="162"
            rx="10"
            ry="7.5"
            fill={`url(#${id('bodyGrad')})`}
            className={isCoding ? 'byte-hand-type-r' : ''}
          />

          {/* Laptop base deck */}
          <rect
            x="100"
            y="189"
            width="160"
            height="8"
            rx="4"
            fill={`url(#${id('laptopBaseGrad')})`}
            stroke="#475569"
            strokeWidth="0.9"
          />
        </g>
      </g>
    </svg>
  );
}
