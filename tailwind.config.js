/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  safelist: [
    "bg-cyber-navy",
    "bg-cyber-purple",
    "bg-cyber-pink",
    "bg-cyber-blue",
    "bg-cyber-whiteish",
    "bg-cyber-green",
    "bg-cyber-charcoal",
    "text-cyber-green",
    "text-cyber-pink",
    "text-cyber-blue",
    "text-cyber-whiteish",
  ],
  theme: {
    extend: {
      colors: {
        "cyber-navy": "#0F172A",
        "cyber-purple": "#7e22ce",
        "cyber-pink": "#ec4899",
        "cyber-blue": "#3b82f6",
        "cyber-whiteish": "#f1f5f9",
        "cyber-green": "#22c55e",
        "cyber-charcoal": "#1e1e2f",
      },
      boxShadow: {
        neon: "0 0 10px #ec4899",
        greenGlow: "0 0 10px #22c55e",
      },
      fontFamily: {
        heading: ["Orbitron", "sans-serif"],
        sans: ["Geist", "sans-serif"],
      },
    },
  },
  plugins: [],
};
