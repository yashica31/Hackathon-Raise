/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,jsx}",
    "./components/**/*.{js,jsx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: {
          DEFAULT: "#12151C",
          soft: "#1B1F29",
          line: "#2A2F3B",
        },
        paper: {
          DEFAULT: "#EDE7DA",
          dim: "#E1D9C8",
          ink: "#20232B",
        },
        brass: {
          DEFAULT: "#C89B3C",
          dim: "#8F6F2C",
          bright: "#E0B75B",
        },
        teal: {
          DEFAULT: "#2F6F6B",
          bright: "#4C9C96",
        },
        rust: {
          DEFAULT: "#B1493D",
        },
        bone: "#E8E6DF",
      },
      fontFamily: {
        display: ["var(--font-fraunces)", "serif"],
        sans: ["var(--font-inter)", "sans-serif"],
        mono: ["var(--font-plex-mono)", "monospace"],
      },
      boxShadow: {
        card: "0 1px 0 rgba(0,0,0,0.4), 0 8px 24px -12px rgba(0,0,0,0.6)",
        stamp: "inset 0 0 0 1px currentColor",
      },
      backgroundImage: {
        grain: "radial-gradient(circle at 1px 1px, rgba(232,230,223,0.045) 1px, transparent 0)",
      },
      backgroundSize: {
        grain: "3px 3px",
      },
    },
  },
  plugins: [],
};
