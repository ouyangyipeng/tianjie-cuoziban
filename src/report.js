// 《天界错字办》 · 夜班鉴定书（Canvas 1080×1440）
import { GAME_INFO, ENDINGS, TOTAL_VARIANTS, getRank } from './data.js';

const W = 1080, H = 1440;
const BRUSH = '"Ma Shan Zheng", "Kaiti SC", "STKaiti", cursive';
const SERIF = '"Noto Serif SC", "Songti SC", "STSong", serif';
const DISPLAY = '"ZCOOL XiaoWei", "Noto Serif SC", serif';
const EN = '"Times New Roman", Georgia, serif';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

// 逐字排布，控制字距；返回总宽度
function spaced(ctx, text, x, y, { gap = 0, font, color, align = 'center', baseline = 'alphabetic' } = {}) {
  ctx.save();
  ctx.font = font; ctx.fillStyle = color; ctx.textBaseline = baseline; ctx.textAlign = 'left';
  const chars = Array.from(text);
  const widths = chars.map(ch => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, chars.length - 1);
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  for (let i = 0; i < chars.length; i++) { ctx.fillText(chars[i], cx, y); cx += widths[i] + gap; }
  ctx.restore();
  return total;
}

function wrapLines(ctx, text, maxWidth, font) {
  ctx.save(); ctx.font = font;
  const closers = '，。、；：！？》」』）…—' ;
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const ch of Array.from(para)) {
      const test = line + ch;
      if (ctx.measureText(test).width > maxWidth && line.length > 0) {
        if (closers.includes(ch)) { line = test; out.push(line); line = ''; }
        else { out.push(line); line = ch; }
      } else { line = test; }
    }
    if (line) out.push(line);
  }
  ctx.restore();
  return out;
}

function paragraph(ctx, text, x, y, maxWidth, lineHeight, { font, color, align = 'center' } = {}) {
  const list = wrapLines(ctx, text, maxWidth, font);
  ctx.save(); ctx.font = font; ctx.fillStyle = color; ctx.textBaseline = 'alphabetic'; ctx.textAlign = align;
  list.forEach((line, i) => ctx.fillText(line, x, y + i * lineHeight));
  ctx.restore();
  return y + (list.length - 1) * lineHeight;
}

function diamond(ctx, x, y, r, color) {
  ctx.save(); ctx.fillStyle = color; ctx.beginPath();
  ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y);
  ctx.closePath(); ctx.fill(); ctx.restore();
}

function cornerMark(ctx, x, y, sx, sy, size = 24) {
  ctx.save();
  ctx.strokeStyle = 'rgba(147,116,68,0.75)'; ctx.lineWidth = 1.6; ctx.lineCap = 'square';
  ctx.beginPath();
  ctx.moveTo(x + sx * size, y); ctx.lineTo(x, y); ctx.lineTo(x, y + sy * size);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(147,116,68,0.42)'; ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + sx * (size - 7), y + sy * 6); ctx.lineTo(x + sx * 6, y + sy * 6); ctx.lineTo(x + sx * 6, y + sy * (size - 7));
  ctx.stroke();
  ctx.restore();
}

// 朱砂印：竖排一到三个字，带做旧缺口
function drawSeal(ctx, cx, cy, size, text, angle, color = '#b13224', paper = '#f5ecd8') {
  const chars = Array.from(text);
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(angle);
  const r = size * 0.14;
  ctx.save();
  rr(ctx, -size / 2, -size / 2, size, size, r); ctx.clip();
  ctx.fillStyle = color; ctx.fillRect(-size / 2, -size / 2, size, size);
  // 印泥浓淡不匀
  const rand = mulberry32(size * 131 + chars.length * 977 + chars[0].charCodeAt(0));
  for (let i = 0; i < 26; i++) {
    const px = (rand() - 0.5) * size, py = (rand() - 0.5) * size, pr = size * (0.05 + rand() * 0.16);
    const grad = ctx.createRadialGradient(px, py, 0, px, py, pr);
    grad.addColorStop(0, 'rgba(70,16,10,0.16)'); grad.addColorStop(1, 'rgba(70,16,10,0)');
    ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.fill();
  }
  // 内框
  ctx.strokeStyle = 'rgba(247,236,215,0.82)'; ctx.lineWidth = Math.max(2, size * 0.022);
  rr(ctx, -size / 2 + size * 0.075, -size / 2 + size * 0.075, size * 0.85, size * 0.85, r * 0.7); ctx.stroke();
  // 文字
  ctx.fillStyle = paper; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const n = chars.length;
  const fs = n === 1 ? size * 0.52 : n === 2 ? size * 0.42 : size * 0.3;
  ctx.font = `${fs}px ${DISPLAY}`;
  chars.forEach((ch, i) => { const y = (i - (n - 1) / 2) * (fs * (n === 2 ? 1.04 : 1.12)); ctx.fillText(ch, 0, y + fs * 0.03); });
  // 崩边与露白
  for (let i = 0; i < 90; i++) {
    const edge = rand() < 0.55;
    const px = (rand() - 0.5) * size, py = (rand() - 0.5) * size;
    if (edge && Math.abs(px) < size * 0.38 && Math.abs(py) < size * 0.38) continue;
    ctx.fillStyle = `rgba(245,236,216,${0.28 + rand() * 0.5})`;
    ctx.beginPath(); ctx.arc(px, py, 0.7 + rand() * 2.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  ctx.restore();
}

async function ensureFonts() {
  if (!document.fonts || !document.fonts.load) return;
  const wants = [
    ['400 160px "Ma Shan Zheng"', '夜班鉴定书错悟零差错版人间偏旁浪客金笔天师铁笔判官混沌校对员人间烟火批发商'],
    ['400 44px "ZCOOL XiaoWei"', '错悟真结局今夜所见人间查无此词建议永久留白'],
  ['400 28px "Noto Serif SC"', '兹证今夜酉时有人挑灯于天界错字办'],
    ['400 23px "ZCOOL XiaoWei"', '查无此词，建议永久留白。'],
    ['600 30px "Noto Serif SC"', '校毕急件离谱指数向老编讨教歧笔图鉴'],
    ['900 68px "Noto Serif SC"', '0123456789 /'],
  ['600 22px "Noto Serif SC"', '经掌灯人复核，本次夜班评定为'],
  ['400 24px "Noto Serif SC"', '值夜校对员于今夜酉时值守错字办'],
  ];
  try { await Promise.all(wants.map(([f, t]) => document.fonts.load(f, t))); } catch (e) {}
  try { await document.fonts.ready; } catch (e) {}
}

function formatDate(date) {
  const d = date instanceof Date ? date : new Date(date || Date.now());
  return `${d.getFullYear()} 年 ${String(d.getMonth() + 1).padStart(2, '0')} 月 ${String(d.getDate()).padStart(2, '0')} 日`;
}

export async function buildReportCanvas(data = {}) {
  await ensureFonts();
  const {
    solved = 8, total = 8, wrong = 0, hints = 0, variants = 0, totalVariants = TOTAL_VARIANTS,
    ending = 'true', date = new Date(), certNo = null, rank = null,
  } = data;
  const rk = rank || getRank(wrong, hints);
  const end = ENDINGS[ending] || ENDINGS.true;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rand = mulberry32(0x0404);
  const PAPER = '#f5ecd8', INK = '#1c2e28', SUB = '#6f5d48', GOLD = '#a9854f', RED = '#b13224';

  // ── 宣纸底 ────────────────────────────────
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#f8f0de'); bg.addColorStop(0.45, '#f3e8d2'); bg.addColorStop(1, '#ecdfc5');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  // 青绿与赭金色的晕染，像古纸上洇开的淡彩
  let wash = ctx.createRadialGradient(80, 40, 20, 80, 40, 520);
  wash.addColorStop(0, 'rgba(86,128,115,0.11)'); wash.addColorStop(1, 'rgba(86,128,115,0)');
  ctx.fillStyle = wash; ctx.fillRect(0, 0, W, H);
  wash = ctx.createRadialGradient(1010, 1380, 20, 1010, 1380, 560);
  wash.addColorStop(0, 'rgba(186,140,74,0.14)'); wash.addColorStop(1, 'rgba(186,140,74,0)');
  ctx.fillStyle = wash; ctx.fillRect(0, 0, W, H);
  // 纸纤维
  for (let i = 0; i < 70; i++) {
    const x = rand() * W, y = rand() * H, len = 40 + rand() * 150, ang = rand() * Math.PI;
    ctx.strokeStyle = `rgba(${rand() < 0.5 ? '112,88,54' : '255,252,242'},${0.04 + rand() * 0.06})`;
    ctx.lineWidth = 0.6 + rand() * 0.9;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.cos(ang) * len * 0.5 + (rand() - 0.5) * 12, y + Math.sin(ang) * len * 0.5 + (rand() - 0.5) * 12, x + Math.cos(ang) * len, y + Math.sin(ang) * len); ctx.stroke();
  }
  // 细颗粒
  for (let i = 0; i < 4200; i++) {
    const x = rand() * W, y = rand() * H, r = 0.4 + rand() * 1.25;
    ctx.fillStyle = rand() < 0.72 ? `rgba(96,74,44,${0.03 + rand() * 0.07})` : `rgba(255,252,244,${0.06 + rand() * 0.14})`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  // 巨大水印
  ctx.save(); ctx.translate(548, 900); ctx.rotate(-0.07);
  ctx.font = `400 620px ${SERIF}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(150,118,66,0.05)'; ctx.fillText('校', 0, 10);
  ctx.restore();

  // ── 双线边框与角饰 ──────────────────────────
  ctx.save();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2.6; rr(ctx, 48, 48, W - 96, H - 96, 5); ctx.stroke();
  ctx.strokeStyle = 'rgba(160,126,72,0.55)'; ctx.lineWidth = 1.2; rr(ctx, 62, 62, W - 124, H - 124, 3); ctx.stroke();
  cornerMark(ctx, 82, 82, 1, 1, 26); cornerMark(ctx, W - 82, 82, -1, 1, 26);
  cornerMark(ctx, 82, H - 82, 1, -1, 26); cornerMark(ctx, W - 82, H - 82, -1, -1, 26);
  diamond(ctx, W / 2, 48, 6, GOLD); diamond(ctx, W / 2, H - 48, 6, GOLD);
  ctx.restore();

  // ── 页眉 ─────────────────────────────────
  drawSeal(ctx, 110, 116, 56, '校', -0.05, RED, PAPER);
  spaced(ctx, '天界印刷厂 · 错字办 · 夜间值勤档案', W / 2, 118, { gap: 5, font: `600 24px ${SERIF}`, color: '#77634b' });
  spaced(ctx, 'THE CELESTIAL ERRATA OFFICE', W / 2, 150, { gap: 5.5, font: `400 15.5px ${EN}`, color: '#9c835c' });

  // ── 大标题 ───────────────────────────────
  ctx.save();
  ctx.font = `400 170px ${BRUSH}`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.shadowColor = 'rgba(70,48,18,0.20)'; ctx.shadowBlur = 7; ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#1b2c26'; ctx.fillText('夜班鉴定书', W / 2, 314);
  ctx.restore();
  // 副题
  ctx.save();
  const lineGrad = (x0, x1) => { const g = ctx.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, 'rgba(169,133,79,0)'); g.addColorStop(1, 'rgba(169,133,79,0.85)'); return g; };
  ctx.lineWidth = 1.4; ctx.strokeStyle = lineGrad(130, 300); ctx.beginPath(); ctx.moveTo(130, 356); ctx.lineTo(300, 356); ctx.stroke();
  ctx.strokeStyle = lineGrad(950, 780); ctx.beginPath(); ctx.moveTo(950, 356); ctx.lineTo(780, 356); ctx.stroke();
  ctx.restore();
  diamond(ctx, 314, 356, 4, GOLD); diamond(ctx, 766, 356, 4, GOLD);
  spaced(ctx, 'NIGHT SHIFT CERTIFICATE', W / 2, 362, { gap: 7, font: `400 17px ${EN}`, color: '#977c54' });

  // ── 分隔纹 ───────────────────────────────
  ctx.save();
  const dg = ctx.createLinearGradient(110, 0, 970, 0);
  dg.addColorStop(0, 'rgba(169,133,79,0)'); dg.addColorStop(0.18, 'rgba(169,133,79,0.7)'); dg.addColorStop(0.5, 'rgba(169,133,79,0.95)'); dg.addColorStop(0.82, 'rgba(169,133,79,0.7)'); dg.addColorStop(1, 'rgba(169,133,79,0)');
  ctx.strokeStyle = dg; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(110, 398); ctx.lineTo(970, 398); ctx.stroke();
  ctx.restore();
  diamond(ctx, W / 2, 398, 6, RED); diamond(ctx, W / 2 - 22, 398, 3, GOLD); diamond(ctx, W / 2 + 22, 398, 3, GOLD);

  // ── 证词 ────────────────────────────────
  spaced(ctx, '兹证今夜酉时，有人挑灯于天界错字办，', W / 2, 452, { gap: 2.2, font: `600 30px ${SERIF}`, color: '#3c342a' });
  spaced(ctx, '替人间收拾了若干荒唐，也添了若干笑声。', W / 2, 498, { gap: 2.2, font: `600 30px ${SERIF}`, color: '#3c342a' });

  // ── 四项统计 ────────────────────────────
  ctx.save();
  rr(ctx, 100, 532, 880, 164, 6);
  ctx.fillStyle = 'rgba(255,251,240,0.55)'; ctx.fill();
  ctx.strokeStyle = 'rgba(159,128,78,0.5)'; ctx.lineWidth = 1.4; ctx.stroke();
  rr(ctx, 106, 538, 868, 152, 4); ctx.strokeStyle = 'rgba(159,128,78,0.2)'; ctx.lineWidth = 1; ctx.stroke();
  for (let i = 1; i < 4; i++) {
    const x = 100 + i * 220;
    ctx.strokeStyle = 'rgba(159,128,78,0.32)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, 552); ctx.lineTo(x, 676); ctx.stroke();
  }
  ctx.restore();
  const stats = [
    { label: '校 毕 急 件', value: `${solved} / ${total}`, en: 'COMPLETED' },
    { label: '离 谱 指 数', value: String(wrong), en: 'ABSURDITY' },
    { label: '向 老 编 讨 教', value: String(hints), en: 'CONSULTED' },
    { label: '歧 笔 图 鉴', value: `${variants} / ${totalVariants}`, en: 'VARIANTS' },
  ];
  stats.forEach((st, i) => {
    const cx = 100 + i * 220 + 110;
    ctx.save();
    ctx.font = `${st.value.length <= 2 ? '900 70px' : '900 52px'} ${SERIF}`;
    ctx.fillStyle = '#1b2d27'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(st.value, cx, 612);
    ctx.restore();
    spaced(ctx, st.label, cx, 652, { gap: 2, font: `600 19.5px ${SERIF}`, color: '#76634c' });
    spaced(ctx, st.en, cx, 674, { gap: 2.6, font: `400 10.5px ${EN}`, color: '#aa9270' });
  });

  // ── 评定框 ──────────────────────────────
  ctx.save();
  rr(ctx, 92, 720, 896, 340, 6);
  ctx.fillStyle = 'rgba(255,251,240,0.52)'; ctx.fill();
  ctx.strokeStyle = 'rgba(159,128,78,0.6)'; ctx.lineWidth = 1.6; ctx.stroke();
  rr(ctx, 100, 728, 880, 324, 4); ctx.strokeStyle = 'rgba(159,128,78,0.22)'; ctx.lineWidth = 1; ctx.stroke();
  // 淡金圆光
  ctx.beginPath(); ctx.arc(540, 876, 142, 0, Math.PI * 2); ctx.fillStyle = 'rgba(183,150,92,0.07)'; ctx.fill();
  ctx.strokeStyle = 'rgba(169,133,79,0.25)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.restore();
  // 红签
  ctx.save();
  ctx.shadowColor = 'rgba(60,30,10,0.22)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
  rr(ctx, 392, 700, 296, 44, 3); ctx.fillStyle = '#9f3529'; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(255,230,190,0.55)'; ctx.lineWidth = 1; rr(ctx, 397, 705, 286, 34, 2); ctx.stroke();
  ctx.restore();
  spaced(ctx, '错 字 办 评 定', 540, 730, { gap: 6, font: `600 22px ${SERIF}`, color: '#fbf1dc' });
  diamond(ctx, 414, 722, 3.2, 'rgba(251,241,220,0.8)'); diamond(ctx, 666, 722, 3.2, 'rgba(251,241,220,0.8)');
  spaced(ctx, '经掌灯人复核，本次夜班评定为', 540, 802, { gap: 2.4, font: `600 22px ${SERIF}`, color: '#7a6750' });
  // 评定称号
  const rankSize = rk.title.length <= 5 ? 112 : rk.title.length <= 6 ? 102 : 92;
  ctx.save();
  ctx.font = `400 ${rankSize}px ${BRUSH}`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.shadowColor = 'rgba(70,48,18,0.18)'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 3;
  ctx.fillStyle = INK; ctx.fillText(rk.title, W / 2, 916);
  ctx.restore();
  // 称号下的小金线
  ctx.save(); ctx.strokeStyle = 'rgba(169,133,79,0.65)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(330, 936); ctx.lineTo(510, 936); ctx.moveTo(570, 936); ctx.lineTo(750, 936); ctx.stroke(); ctx.restore();
  diamond(ctx, 540, 936, 5, RED);
  paragraph(ctx, rk.desc, W / 2, 976, 790, 39, { font: `400 23px ${SERIF}`, color: '#493f33', align: 'center' });
  // 结局印
  drawSeal(ctx, 930, 764, 102, end.seal, 0.1, RED, PAPER);

  // ── 所见人间 / 留给天机的备注 ─────────────────
  ctx.save();
  rr(ctx, 104, 1090, 872, 118, 6); ctx.fillStyle = 'rgba(255,251,240,0.46)'; ctx.fill();
  ctx.strokeStyle = 'rgba(159,128,78,0.42)'; ctx.lineWidth = 1.3; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(520, 1108); ctx.lineTo(520, 1190); ctx.stroke();
  ctx.restore();
  spaced(ctx, '今 夜 所 见 人 间', 312, 1122, { gap: 4, font: `600 17px ${SERIF}`, color: '#8a7354' });
  const leftVal = ending === 'bad' ? '零差错版人间 · 坏结局' : '错悟 · 真结局';
  spaced(ctx, leftVal, 312, 1172, { gap: 0, font: `400 ${ending === 'bad' ? 34 : 44}px ${BRUSH}`, color: INK });
  spaced(ctx, '留 给 天 机 的 备 注', 748, 1122, { gap: 4, font: `600 17px ${SERIF}`, color: '#8a7354' });
  const rightVal = ending === 'bad' ? '完美无缺，万籁俱寂。' : '查无此词，建议永久留白。';
  spaced(ctx, rightVal, 748, 1172, { gap: 2, font: `400 25px ${DISPLAY}`, color: '#3f362c' });

  // ── 页脚 ────────────────────────────────
  ctx.save();
  const fg = ctx.createLinearGradient(110, 0, 970, 0);
  fg.addColorStop(0, 'rgba(169,133,79,0.2)'); fg.addColorStop(0.5, 'rgba(169,133,79,0.8)'); fg.addColorStop(1, 'rgba(169,133,79,0.2)');
  ctx.strokeStyle = fg; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(110, 1240); ctx.lineTo(970, 1240); ctx.stroke();
  ctx.restore();
  diamond(ctx, W / 2, 1240, 4.5, GOLD);
  const dateStr = formatDate(date);
  spaced(ctx, `值班日期　${dateStr} · 酉时启，寅时毕`, 112, 1278, { gap: 1.8, font: `600 20px ${SERIF}`, color: '#6e5c46', align: 'left' });
  const no = certNo || `TY-0404-${String(new Date(date).getFullYear()).slice(2)}${String(new Date(date).getMonth() + 1).padStart(2, '0')}${String(new Date(date).getDate()).padStart(2, '0')}`;
  spaced(ctx, `档案编号　${no}`, 968, 1278, { gap: 1.8, font: `600 19px ${SERIF}`, color: '#6e5c46', align: 'right' });
  spaced(ctx, '人间从不完美，却总有人愿意把错字，改成新的故事。', 112, 1326, { gap: 1.2, font: `400 21px ${SERIF}`, color: '#6e5c46', align: 'left' });
  spaced(ctx, '错字办 · 老编 代签', 966, 1328, { gap: 2, font: `400 36px ${BRUSH}`, color: '#25332d', align: 'right' });
  diamond(ctx, 966, 1346, 3.4, RED);

  // ── 老照片式暗角 ─────────────────────────────
  const vg = ctx.createRadialGradient(W / 2, H / 2, 420, W / 2, H / 2, 920);
  vg.addColorStop(0, 'rgba(90,64,30,0)'); vg.addColorStop(1, 'rgba(90,64,30,0.15)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

  return canvas;
}

export async function generateReport(data = {}) {
  const canvas = await buildReportCanvas(data);
  return canvas.toDataURL('image/png');
}

export const REPORT_SIZE = { width: W, height: H, game: GAME_INFO.title };
