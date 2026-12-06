/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#08151e",
        surface: "#0f2531",
        "surface-raised": "#153748",
        "text-primary": "#f4fbff",
        "text-secondary": "#b9ccd5",
        "text-muted": "#7e98a5",
        "border-subtle": "rgba(145, 198, 216, .18)",
        "accent-primary": "#25b9d1",
        "accent-secondary": "#5d8fd1",
        "status-success": "#2ac58b",
        "status-warning": "#f3c95b",
        "status-danger": "#f07878",
        "status-info": "#69add8",
      },
    },
  },
  plugins: [],
};
