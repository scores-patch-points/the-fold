// resolve the theme before first paint: a stored light/dark choice wins, otherwise follow the system
(function () { try { var t = localStorage.getItem("fold-chat:theme"); if (t !== "light" && t !== "dark") t = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"; document.documentElement.setAttribute("data-theme", t); } catch (e) {} })();
