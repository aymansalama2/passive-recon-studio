/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#07141e",
        surface: "#0c1f2b",
        "surface-raised": "#0f2735",
        "text-primary": "#e8f1f3",
        "text-secondary": "#8aa0aa",
        "text-muted": "#627a86",
        "border-subtle": "rgba(143, 180, 185, .15)",
        "accent-primary": "#5be4d2",
        "accent-secondary": "#a79bff",
        "status-success": "#5be4d2",
        "status-warning": "#f7c76b",
        "status-danger": "#ff8d85",
        "status-info": "#a79bff",
      },
    },
  },
  plugins: [],
};
