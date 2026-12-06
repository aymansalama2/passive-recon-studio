/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#f6efe7",
        surface: "#fffaf3",
        "surface-raised": "#fff1df",
        "text-primary": "#3c2118",
        "text-secondary": "#6f5446",
        "text-muted": "#927665",
        "border-subtle": "rgba(109, 62, 42, .16)",
        "accent-primary": "#c85d2f",
        "accent-secondary": "#7e3040",
        "status-success": "#b87512",
        "status-warning": "#d2682f",
        "status-danger": "#a73d37",
        "status-info": "#8b5a40",
      },
    },
  },
  plugins: [],
};
