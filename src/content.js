// All site copy lives here.
// main: only confirmed content. dev: full placeholder content.
// A section renders only when its content exists.
// Items marked PLACEHOLDER are not confirmed yet.

export const site = {
  name: 'CJ Meyer',
  avatar: '/cj-pixel.jpg',
  tagline: "Hi! I'm CJ and I build mobile and web apps from Stellenbosch, South Africa.",

  // PLACEHOLDER
  hero: {
    headline: "Hi, I'm CJ Meyer, a placeholder headline about what I do and who I do it for",
    cta: { label: 'Contact me!', href: '#contact' },
    credentials: [
      'Placeholder: years of experience and focus area.',
      'Placeholder: industries, clients, or location.',
    ],
  },

  works: [
    {
      title: 'QRescue',
      year: '2026',
      summary:
        "Stick a QR code on your car, keys or bag. Anyone who scans it can tell you something's wrong (lights on, blocking the driveway), and you get a push notification. They never see your name or number.",
      tags: ['React', 'PWA', 'AWS', 'Web push'],
      image: '/works/qrescue.jpg',
      background: '#fdf8f4',
      menuBackground: '#f87c58',
      href: 'https://qrescue.link',
      linkLabel: 'qrescue.link',
    },
    {
      title: 'Nag Alarm',
      year: '2026',
      summary:
        "An Android alarm clock you can't switch off half asleep. First you finish a chain of challenges: math, walking, tracing shapes, or tapping an NFC tag in another room. Works with a Wear OS watch, and never goes online.",
      tags: ['Kotlin', 'Jetpack Compose', 'Wear OS'],
      image: '/works/nagalarm.jpg',
      background: '#1d1c2e',
      menuBackground: '#605898',
      dark: true,
      href: 'https://play.google.com/store/apps/details?id=com.nagalarm',
      linkLabel: 'Google Play',
    },
  ],

  tools: [
    {
      title: 'MicGate',
      summary: "One mute button for every mic on your Mac, so no app can listen while you think you're muted.",
      tags: ['For Mac'],
      image: '/works/micgate.jpg',
      href: 'https://github.com/19007361/macbook-universal-mic',
    },
    {
      title: 'DeepSeek Usage',
      summary: 'Your DeepSeek API balance in the Mac menu bar, with spend stats and low-balance alerts.',
      tags: ['For Mac'],
      image: '/works/deepseek-usage.jpg',
      href: 'https://github.com/19007361/deepseek-usage-mac-menubar',
    },
    {
      title: 'Claude Usage',
      summary: 'Your Claude plan limits on Android: an app, a home-screen widget and a Wear OS tile, with alerts before you run out.',
      tags: ['For Android', 'Wear OS'],
      image: '/works/claude-usage.jpg',
      href: 'https://github.com/19007361/claude-usage-android',
    },
  ],

  games: [
    {
      title: 'Smart Ass board game helper',
      image: '/games/smart-ass.jpg',
      background: '#ffd33f',
      href: '/games/smart-ass',
    },
    {
      title: 'Millionaire score helper',
      image: '/games/millionaire.jpg',
      background: '#1f38d2',
      dark: true,
      href: '/games/millionaire',
    },
    {
      title: '6-Dice score helper',
      image: '/games/six-dice.jpg',
      background: '#1e4d2b',
      dark: true,
      href: '/games/six-dice',
    },
    {
      title: 'Yahtzee score helper',
      image: '/games/yahtzee.jpg',
      background: '#1e4d2b',
      dark: true,
      href: '/games/yahtzee',
    },
    {
      title: 'Music trivia',
      image: '/games/music-trivia.jpg',
      background: '#ffd23f',
      href: '/games/music-trivia',
    },
    {
      title: 'Trivia Bets',
      image: '/games/trivia-bets.jpg',
      background: '#17181c',
      dark: true,
      href: '/games/trivia-bets',
    },
  ],

  // PLACEHOLDER
  story: {
    lead: 'A placeholder line that sums up the story in one or two sentences.',
    paragraphs: [
      'Placeholder paragraph about background, where it started, and what led here.',
      'Placeholder paragraph about how I work, what I care about, and what I am doing now.',
    ],
  },

  // PLACEHOLDER
  contact: {
    headline: "Let's work together",
    blurb: 'Placeholder: tell me about your project or idea and I will reply by email.',
    label: 'Send message',
    href: '#contact',
  },

  links: [
    { label: 'GitHub', href: 'https://github.com/19007361' },
    { label: 'LinkedIn', href: 'https://www.linkedin.com/in/cjmeyer96' },
  ],
};
