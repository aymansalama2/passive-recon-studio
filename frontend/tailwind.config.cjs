/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#211210",
        surface: "#321d18",
        "surface-raised": "#45271e",
        "text-primary": "#fff8ec",
        "text-secondary": "#d8c5ad",
        "text-muted": "#a98b70",
        "border-subtle": "rgba(255, 222, 185, .18)",
        "accent-primary": "#f28a3d",
        "accent-secondary": "#9b4456",
        "status-success": "#f4c95d",
        "status-warning": "#f28a3d",
        "status-danger": "#e46b47",
        "status-info": "#e6cdb0",
      },
    },
  },
  plugins: [],
};
