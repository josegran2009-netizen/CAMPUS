export const THEME_COOKIE = "campus-theme";
export type ThemePref = "dark" | "light" | "system";

export function parseTheme(value: string | undefined): ThemePref {
  return value === "light" || value === "system" ? value : "dark";
}

/**
 * Script que corre antes de pintar: aplica el tema "Automático" según el
 * sistema y ajusta el color de la barra del navegador. Evita parpadeos.
 */
export const themeScript = `(function(){try{
var m=document.cookie.match(/(?:^|; )${THEME_COOKIE}=([^;]+)/);var p=m?m[1]:"dark";
var t=p==="system"?(matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"):(p==="light"?"light":"dark");
var d=document.documentElement;d.dataset.theme=t;
var c=document.querySelector('meta[name="theme-color"]');if(c)c.setAttribute("content",t==="light"?"#f4f6fb":"#080b1a");
}catch(e){}})();`;
