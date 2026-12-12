import { STORAGE_KEYS } from "@/lib/utils/storage";

/**
 * Skrip anti-FOUC (Server Component, tanpa JS klien): membaca tema gelap/terang,
 * kejernihan Liquid Glass, dan mode Kedalaman 4D sebelum React
 * hidrasi agar tidak pernah terjadi kilatan warna ataupun hydration mismatch.
 */
export function ThemeScript() {
  const themeKey = JSON.stringify(STORAGE_KEYS.theme);
  const lookKey = JSON.stringify(STORAGE_KEYS.glassLook);
  const spatialKey = JSON.stringify(STORAGE_KEYS.spatialMode);
  const js = [
    `try{`,
    `var r=document.documentElement;`,
    `var t=localStorage.getItem(${themeKey});`,
    `var d=t?t==='dark':matchMedia('(prefers-color-scheme: dark)').matches;`,
    `r.classList.toggle('dark',d);r.dataset.theme=d?'dark':'light';`,
    `var gl=localStorage.getItem(${lookKey});`,
    `if(gl!==null){var n=Math.max(0,Math.min(100,Math.round(Number(gl))));if(isFinite(n)){var f=n/100;var ac=Math.pow(f,1.45);r.dataset.glassLook=String(n);r.style.setProperty('--glass-look-blur',(4.5+f*9.5).toFixed(1)+'px');r.style.setProperty('--glass-look-alpha-light',(0.012+ac*0.22).toFixed(4));r.style.setProperty('--glass-look-alpha-dark',(0.018+ac*0.2).toFixed(4));r.style.setProperty('--glass-look-scale',(1-f*0.26).toFixed(3));}}`,
    `var sp=localStorage.getItem(${spatialKey});`,
    `if(sp==='eco'){r.dataset.spatial='eco';r.dataset.renderQuality='lite';}`,
    `}catch(e){}`,
  ].join("");
  return <script dangerouslySetInnerHTML={{ __html: js }} />;
}
