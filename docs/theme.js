// SPDX-License-Identifier: GPL-3.0-only
// Apply the saved palette before loading the stylesheet, including offline.
'use strict';
const themeKey='sky-dot:theme:'+new URL('./',location.href).pathname;
function applyTheme(night){
    document.documentElement.dataset.theme=night?'night':'day';
    document.querySelector('meta[name=theme-color]').content=night?'#000000':'#f6f7fa';
}
try{applyTheme(localStorage.getItem(themeKey)==='night');}catch{applyTheme(false);}
