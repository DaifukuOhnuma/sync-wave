import { button } from "./prefs";
const logo = `<svg viewBox="-4 -2 410 155" role="img" aria-label="Sync-wave">
<g transform="translate(28 0) skewX(-10)" fill="currentColor" fill-rule="evenodd">
<path d="M88 0H15L0 15V34L10 43H64V52H0V69H72L87 54V35L76 26H22V17H88Z"/>
<path d="M90 0H118L141 25L163 0H190L151 42V69H129V42Z"/>
<path d="M197 0H219L264 43V0H285V69H264L218 26V69H197Z"/>
<path d="M379 0H309L294 15V54L309 69H379V51H317V18H379Z"/>
<path fill="#5ff9f6" d="M366 27H405V42H366Z"/>
<path d="M0 82H23L37 125L52 82H73L88 125L101 82H124L100 151H77L62 109L48 151H24Z"/>
<path d="M109 151L154 82H179L223 151H197L190 139H143L136 151ZM153 122H180L167 100Z"/>
<path d="M196 82H222L250 129L277 82H303L260 151H239Z"/>
<path d="M306 82H391V100H328V108H378V124H328V133H391V151H306Z"/></g></svg>`;
export const mark = `<svg viewBox="0 0 56 36" width="42" fill="currentColor" aria-hidden="true"><path d="M0 27L11 9H19L8 27ZM11 34L30 2H38L19 34ZM27 27L38 9H46L35 27ZM38 27L49 9H56L45 27Z"/></svg>`;
export function title() {
  return `<div class="home">
 <header>${mark}<b>FIRST SYNCHRONIZATION</b><i></i><span>01　 /　 01</span></header>
 <div class="hero"><h1>${logo}</h1>
 <p>PLAY THE SOUND. <strong>SHOOT THE SILENCE.</strong></p>
 <nav>${button("start", "<span>Start</span><b aria-hidden='true'>↗</b>", "primary")}
 ${button("stages", "Stage Select")}${button("studio", "Studio")}${button("settings", "Settings")}${button("credits", "Credits")}</nav></div>
 <footer><div class="soundmark">▏▎▍▎▏</div> START で音声を有効化 <i></i> <span>128 BPM　 /　 D MINOR</span></footer>
 <aside><small>AREA　01</small><b>CARRIER</b><span>05:30</span></aside>
 </div>`;
}
