/** The pencil version of a panel, drawn by the app from the plan. It costs nothing, so it can change with every edit. */
import React from 'react';
import type { Panel, Side, Story } from './types';
import { SIDES } from './story';

const X: Record<Side, number> = { left: 95, center: 200, right: 305 };
/** How tall people are, and where the ground is, for each view */
const VIEWS: Record<string, { size: number; ground: number }> = {
    wide: { size: 78, ground: 232 }, full: { size: 165, ground: 272 }, medium: { size: 290, ground: 420 }, 'close-up': { size: 520, ground: 640 },
    'over-the-shoulder': { size: 250, ground: 380 }, 'high-angle': { size: 110, ground: 232 }, 'low-angle': { size: 330, ground: 400 },
};

const Figure: React.FC<{ x: number; ground: number; size: number; name: string; back?: boolean }> = ({ x, ground, size, name, back }) => {
    const top = ground - size, head = size * 0.13, w = size * 0.17;
    const neck = top + head * 2;
    return (
        <g>
            <path d={`M${x - w} ${neck + size * 0.36} Q${x - w * 1.1} ${neck + 2} ${x} ${neck + 1} Q${x + w * 1.1} ${neck + 2} ${x + w} ${neck + size * 0.36} Z`} fill="#FFFFFF" />
            <path d={`M${x - w * 0.55} ${neck + size * 0.36} L${x - w * 0.6} ${ground} M${x + w * 0.55} ${neck + size * 0.36} L${x + w * 0.6} ${ground}`} />
            <ellipse cx={x} cy={top + head} rx={head * 0.86} ry={head} fill="#FFFFFF" />
            {back ? <path d={`M${x - head * 0.6} ${top + head * 0.5} q${head * 0.6} ${head * 0.7} ${head * 1.2} 0`} />
                : <path d={`M${x - head * 0.86} ${top + head * 0.95} q${head * 0.86} ${head * 0.25} ${head * 1.72} 0 M${x} ${top + head * 0.1} v${head * 1.7}`} opacity=".55" />}
            <text x={x} y={size < 120 ? ground + 18 : Math.min(286, neck + size * 0.2)} textAnchor="middle" stroke="#FFFFFF" strokeWidth="5" paintOrder="stroke" fill="#1C6FA0" fontSize="17" fontWeight="700">{name}</text>
        </g>
    );
};

export const Sketch: React.FC<{ story: Story; panel: Panel; label: string; /** Width by height, when it is not a wide one */ shape?: number }> = ({ story, panel, label, shape }) => {
    // In a narrower picture everybody moves closer together instead of being cut off
    const wide = shape ? 300 * shape : 400, across = wide / 400;
    const place = story.places.find(p => p.id === panel.placeId);
    const view = VIEWS[panel.shot] || VIEWS.medium;
    const near = panel.shot === 'close-up';
    const horizon = panel.shot === 'high-angle' ? 70 : panel.shot === 'low-angle' ? 262 : 178;
    const marks = (place?.landmarks || []).slice(0, 5);
    return (
        <svg className="sketch" viewBox={`0 0 ${wide} 300`} preserveAspectRatio="xMidYMid slice" role="img" aria-label={label}
            fill="none" stroke="#3E9CC6" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <rect width="400" height="300" fill={panel.time === 'night' ? '#DCE9F1' : '#FFFFFF'} stroke="none" />
            {panel.time === 'night' ? <path d={`M${wide - 48} 28 a20 20 0 1 0 14 34 a16 16 0 1 1 -14 -34`} /> : <circle cx={wide - 50} cy={panel.time === 'evening' ? horizon : 48} r="19" />}
            {!near && <path d={`M0 ${horizon} C90 ${horizon - 4} 260 ${horizon + 5} 400 ${horizon - 1}`} />}
            {!near && marks.map((mark, i) => {
                const x = (marks.length === 1 ? 200 : 46 + (i * 308) / (marks.length - 1)) * across, h = 34 + ((i * 17) % 26);
                return (
                    <g key={i} opacity=".8">
                        <path d={`M${x - 20} ${horizon} l3 ${-h} l34 -2 l3 ${h + 2} M${x - 14} ${horizon - 8} l18 -14 M${x - 14} ${horizon - 20} l18 -14`} />
                        <text x={x} y={horizon - h - 8} textAnchor="middle" fill="#1C6FA0" stroke="none" fontSize="14">{mark.length > 16 ? `${mark.slice(0, 15)}…` : mark}</text>
                    </g>
                );
            })}
            {SIDES.flatMap(side => {
                const here = panel.characters.filter(c => c.side === side);
                return here.map((c, i) => (
                    <Figure key={c.id} x={X[side] * across + (i - (here.length - 1) / 2) * Math.min(56, view.size * 0.4)} ground={view.ground} size={view.size * (i % 2 ? 0.9 : 1)}
                        name={story.cast.find(m => m.id === c.id)?.name || ''} back={panel.shot === 'over-the-shoulder' && c === panel.characters[0]} />
                ));
            })}
        </svg>
    );
};
