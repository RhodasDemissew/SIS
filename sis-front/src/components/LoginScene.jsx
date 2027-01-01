import React from 'react';

const GOOD = '#2A8A57';
const FAIR = '#C98500';
const MARKS = [
  ['Mathematics', 92], ['English', 88], ['Amharic', 95], ['General Science', 76], ['Social Studies', 64],
];
const AVERAGE = Math.round(MARKS.reduce((sum, [, mark]) => sum + mark, 0) / MARKS.length);

/** A report card with a bar for each course. 300 wide, 352 high. */
export function ReportPaper() {
  return (
    <g>
      <rect x="8" y="10" width="300" height="352" rx="20" fill="#1E1B4B" opacity="0.35" />
      <rect width="300" height="352" rx="20" fill="#fff" />
      <text x="28" y="48" fontSize="23" fontWeight="700" fill="#14132E">Report card</text>
      <path d="M28 68H272" stroke="#DDE0F2" strokeWidth="2" />
      {MARKS.map(([course, mark], i) => (
        <g key={course} transform={`translate(28 ${98 + i * 51})`}>
          <text fontSize="16" fill="#3B3A5A">{course}</text>
          <text x="244" textAnchor="end" fontSize="16" fontWeight="700" fill="#14132E">{mark}%</text>
          <rect y="11" width="244" height="10" rx="5" fill="#E8EAF7" />
          <rect y="11" width={2.44 * mark} height="10" rx="5" fill={mark >= 70 ? GOOD : FAIR} className="grow-bar" style={{ animationDelay: `${0.2 + i * 0.12}s` }} />
        </g>
      ))}
    </g>
  );
}

const BOOKS = [
  ['Amharic', 34, 232, '#F5B82E', '#14132E'],
  ['Science', 0, 250, '#2A8A57', '#fff'],
  ['English', 24, 236, '#F08A6B', '#14132E'],
  ['Mathematics', 4, 274, '#C7CBFA', '#14132E'],
];

/** Four course books, one on top of the other. 278 wide, 176 high. */
export function BookStack() {
  return (
    <g>
      {BOOKS.map(([title, x, width, cover, ink], i) => (
        <g key={title} transform={`translate(${x} ${i * 44})`}>
          <rect width={width} height="44" rx="7" fill={cover} />
          <path d={`M${width} 7H${width - 26}Q${width - 36} 22 ${width - 26} 37H${width}Z`} fill="#FFFDF5" />
          <path d={`M${width} 17H${width - 30}M${width} 27H${width - 30}`} stroke="#CFCBB8" strokeWidth="2" />
          <text x="24" y="29" fontSize="18" fontWeight="700" fill={ink}>{title}</text>
        </g>
      ))}
    </g>
  );
}

/** A student reading, sitting at y = 392 and facing the report card. */
function Student() {
  const skin = '#8A5537';
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      <path d="M176 368H276Q296 368 299 390L312 520" fill="none" stroke="#0E0D24" strokeWidth="44" />
      <path d="M292 532H324Q352 536 354 558H292Z" fill="#fff" />
      <path d="M172 370H246Q266 370 267 392L272 522" fill="none" stroke="#1B1942" strokeWidth="44" />
      <path d="M250 534H284Q312 538 314 560H250Z" fill="#fff" />
      <path d="M250 556H314V567H250Z" fill="#F5B82E" />
      <path d="M292 554H354V565H292Z" fill="#DB9A12" />

      <circle cx="176" cy="160" r="56" fill="#17111F" />
      <path d="M172 200H206V256H172Z" fill="#744629" />
      <path d="M134 392C124 330 130 276 152 254Q186 234 218 254C236 280 232 334 224 392Z" fill="#F5B82E" />
      <path d="M168 246L190 276L212 246L200 240H178Z" fill="#fff" />
      <path d="M160 168Q160 134 196 134Q232 136 232 176Q232 222 198 224Q162 220 160 168Z" fill={skin} />
      <path d="M152 176Q148 122 196 118Q236 120 236 158Q212 152 196 142Q186 164 168 170L166 190Z" fill="#17111F" />
      <circle cx="166" cy="188" r="10" fill={skin} />
      <path d="M196 178Q201 183 206 178M218 178Q222 183 227 178" fill="none" stroke="#17111F" strokeWidth="3.5" />
      <path d="M200 201Q210 210 221 200" fill="none" stroke="#fff" strokeWidth="4" />

      <path d="M240 282L286 302L332 282V330L286 350L240 330Z" fill="#E35D43" />
      <path d="M244 274L286 292L328 274V322L286 340L244 322Z" fill="#fff" />
      <path d="M286 292V340M254 290L276 299M254 303L276 312M318 290L296 299M318 303L296 312" stroke="#B9BDE8" strokeWidth="3" />
      <path d="M170 282Q176 330 198 342L240 336" fill="none" stroke="#DB9A12" strokeWidth="32" />
      <circle cx="252" cy="333" r="14" fill={skin} />
    </g>
  );
}

/** The login picture: a student reading on a stack of course books, beside a report card and its average. */
export default function LoginScene({ className = '' }) {
  return (
    <svg viewBox="0 0 720 590" aria-hidden="true" className={className}>
      <circle cx="380" cy="300" r="286" fill="#fff" opacity="0.07" />
      <path d="M20 569H700" stroke="#fff" strokeOpacity="0.35" strokeWidth="4" strokeLinecap="round" />
      <g transform="translate(374 42) rotate(3)"><ReportPaper /></g>
      <g transform="translate(46 392)"><BookStack /></g>
      <Student />
      <g transform="translate(590 452)">
        <circle cx="5" cy="7" r="82" fill="#1E1B4B" opacity="0.35" />
        <circle r="82" fill="#fff" />
        <circle r="62" fill="none" stroke="#E8EAF7" strokeWidth="14" />
        <circle
          r="62" fill="none" stroke={GOOD} strokeWidth="14" strokeLinecap="round" transform="rotate(-90)"
          pathLength="100" strokeDasharray={`${AVERAGE} 100`} className="fill-ring"
        />
        <text y="4" textAnchor="middle" fontSize="33" fontWeight="700" fill="#14132E">{AVERAGE}%</text>
        <text y="25" textAnchor="middle" fontSize="15" fill="#3B3A5A">Average</text>
      </g>
    </svg>
  );
}
