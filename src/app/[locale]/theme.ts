// Bufala opens in light for everyone; dark is each person's own choice, kept in
// this browser only while it's on. The script runs in the page head (layout.tsx),
// before anything is drawn, so a dark page never flashes light first.
// Not in theme-switch.tsx: a server component can't read a value from a client file.
export const THEME_KEY = "bufala-theme";

export const APPLY_THEME =
  `try{if(localStorage.getItem("${THEME_KEY}")==="dark")document.documentElement.dataset.theme="dark"}catch(e){}`;
