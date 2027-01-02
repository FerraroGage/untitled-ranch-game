/** The pages about money: the store at home, the choice at the gate, and the slit in the bunker door. Each one only turns numbers into a page, so they can be checked without a screen. */
import './stay.css';
import { GEAR, LOOT, type Gear, type GearId, type LootId } from '../data/balance';
import { FRESH, nextPay, streak } from '../sim/pay';
import { TRADE } from '../sim/bunker';
import { ICON } from './icons';
import { esc, money } from './text';
export type Pic = (id: string) => string;
/** The shelves of the store. Anything not named here finds its own way onto the last one. */
export const SHELVES: [string, GearId[]][] = [['Healing', ['medkit', 'bandage', 'rag', 'patch', 'painkiller']], ['Light', ['flashlight', 'batteries', 'longcell', 'flare']], ['Food and drink', ['beans', 'jerky', 'chocolate', 'water', 'coffee', 'meal']], ['Guns and ammo', ['pistol', 'pistolAmmo', 'shotgun', 'shells', 'rifle', 'rifleAmmo']], ['Scare the creature', ['horn', 'lure', 'banger', 'flashpot', 'tablets']], ['Tools and hunting', ['axe', 'spade', 'pick', 'knife', 'seeds', 'scent', 'call', 'bait']]];
/** What stands on each shelf: everything for sale, and whatever else is already at home. */
export function shelves(own: Gear): [string, GearId[]][] { const all = (Object.keys(GEAR) as GearId[]).filter((k) => !GEAR[k].made || own[k] > 0), named = new Set(SHELVES.flatMap((s) => s[1])); return [...SHELVES.map(([n, l]) => [n, l.filter((k) => all.includes(k))] as [string, GearId[]]), ['More', all.filter((k) => !named.has(k))] as [string, GearId[]]].filter((s) => s[1].length); }
/** How many times something can be bought with this money and this much room for it. */
export const canBuy = (cash: number, own: number, k: GearId, price = GEAR[k].price) => Math.max(0, Math.min(Math.floor(cash / Math.max(1, price)), Math.ceil((GEAR[k].max - own) / GEAR[k].gives)));
const amount = (k: GearId, n: number) => GEAR[k].gives > 1 ? `${GEAR[k].gives * n} ${GEAR[k].name.toLowerCase()}` : n > 1 ? String(n) : '', step = (a: string, k: string, n: string, less: boolean, more: boolean, what: string) => `<div class="step"><button data-a="${a}" data-v="-1" data-k="${k}" aria-label="${what}, fewer" ${less ? '' : 'disabled'}>-</button><i>${n}</i><button data-a="${a}" data-v="1" data-k="${k}" aria-label="${what}, more" ${more ? '' : 'disabled'}>+</button></div>`;
const tile = (act: string, k: GearId, on: boolean, price: string, tag: string, dim: boolean, pic: Pic) => `<button data-a="${act}" data-v="${k}" class="${on ? 'on' : ''} ${dim ? 'no' : ''}" aria-pressed="${on}">${pic(k)}<span>${esc(GEAR[k].name)}</span><strong>${price}</strong>${tag ? `<em class="go">${tag}</em>` : ''}</button>`;
export interface Store { cash: number; stash: Gear; pack: Gear; pick: GearId; n: number }
export function storeHtml(s: Store, pic: Pic): string {
  const list = shelves(s.stash), all = list.flatMap((q) => q[1]), k = all.includes(s.pick) ? s.pick : all[0], G = GEAR[k], own = s.stash[k], most = G.made ? 0 : canBuy(s.cash, own, k), n = Math.max(1, Math.min(s.n, most)), full = own >= G.max;
  const buy = G.made ? `<p class="sub">Not for sale. ${G.found ? 'You find it on the ranch.' : 'You make it on the ranch.'}</p>` : `<div class="buy">${step('qty', k, String(n), n > 1, n < most, 'How many')}<button class="stamp big prime" data-a="buy" data-v="${k}" ${most ? '' : 'disabled'}>${full ? 'You have all you can keep' : most ? `Buy ${amount(k, n) ? amount(k, n) + ' ' : ''}for ${money(G.price * n)}` : `You need ${money(G.price - s.cash)} more`}</button></div>`;
  return `<div class="store"><div class="shelf"><p class="sub">Everyone gets a weak flashlight for free. You lose what you take with you if you die. The rest is safe.</p>${list.map(([name, l]) => `<h3>${name}</h3><div class="tiles">${l.map((q) => tile('gearpick', q, q === k, GEAR[q].made ? (GEAR[q].found ? 'Found' : 'Made') : money(GEAR[q].price), s.stash[q] ? `You have ${s.stash[q]}` : '', !GEAR[q].made && !s.stash[q] && s.cash < GEAR[q].price, pic)).join('')}</div>`).join('')}</div>
    <aside class="ware"><div class="what">${pic(k)}<div><b>${esc(G.name)}</b><p>${esc(G.note)}</p></div></div><div class="facts"><div><span>Price</span><b>${G.made ? 'None' : money(G.price)}${G.gives > 1 && !G.made ? ` for ${G.gives}` : ''}</b></div><div><span>You own</span><b>${own} of ${G.max}</b></div>${own ? `<div><span>Take with you</span><div class="step"><button data-a="unpack" data-v="${k}" aria-label="Take fewer" ${s.pack[k] > 0 ? '' : 'disabled'}>-</button><i>${s.pack[k]}</i><button data-a="packmore" data-v="${k}" aria-label="Take more" ${s.pack[k] < own ? '' : 'disabled'}>+</button></div></div>` : ''}</div>${buy}<p class="cashline">You have <b>${money(s.cash)}</b></p>${own && s.pack[k] < own ? `<p class="sub">${own - s.pack[k]} will stay safe at home.</p>` : ''}</aside></div>`;
}
export interface Gate { /** My part of the pot, and what leaving here pays with all I carry. */ share: number; take: number; pays: number; night: number; /** Everyone still in, me included. */ here: number }
/** What a stay has come to and what another night would add. */
export const nights = (night: number) => { const n = streak(night); return n ? `${n} night${n > 1 ? 's' : ''} in a row` : 'No nights yet'; };
export function gateHtml(g: Gate): string {
  const more = g.here > 1;
  return `<div class="gate" role="dialog" aria-label="Are you sure you want to leave?"><h1>Are you sure you want to leave?</h1><div class="yesno"><button class="stamp big prime" data-a="leavenow">Yes<strong>+${money(g.take)}</strong></button><button class="stamp ink big" data-a="close">No</button></div><p class="sub">${g.pays > 1 ? 'This exit pays 15% more. ' : ''}You keep your gear. If you stay, tonight pays ${money(nextPay(g.night))}${more ? `, split between ${g.here} players` : ''}. If you die, you lose the money.</p></div>`;
}
/** The line at the edge of the screen about money, while it matters. */
export const purse = (share: number, night: number, day: boolean) => `<b>${money(share)}</b><span>your money</span><p>${streak(night) ? `${nights(night)}. ` : ''}Night ${night} pays ${money(nextPay(night))}${day ? '' : ' at sunrise'}</p>`;
/** What the voice behind the door says. Short, and never about anything but the business at hand. */
export const TALK = {
  van: ['What do you need?', 'Make it quick.', 'Cash first. Then you get the box.', 'I do not open the door. Just the slot.'],
  day: ['Closer. Not that close.', 'Money first. Then we talk.', 'I heard you coming since the trail.', 'You again. Good.', 'Hands where I can see them.'],
  night: ['Quick. It is out tonight.', 'Keep your voice down.', 'It costs more at night. You know why.', 'Are you alone? Are you sure?'],
  bought: ['Mind your fingers.', 'There. Take it.', 'Now you owe me nothing.', 'Good choice.', 'Do not wave that around.'],
  loot: ['I can use that.', 'Not much. But fine.', 'The sell box pays more. I am closer.'],
  poor: ['That is not enough.', 'Come back with money.'],
  shut: ['Not now. It is close.', 'Go away. Quietly.', 'Shh.'],
};
export interface Deal { open: boolean; list: readonly (readonly [GearId, number, number])[]; share: number; gear: Gear; items: readonly string[]; pick: GearId | ''; n: number; said: string; night: boolean; here: number; /** Buying from the van instead of the bunker. */ van?: boolean }
export function dealHtml(d: Deal, pic: Pic): string {
  const k = (d.list.find((w) => w[0] === d.pick) ?? d.list.find((w) => w[1] > 0) ?? d.list[0])?.[0], w = d.list.find((q) => q[0] === k), loot = Math.floor(d.items.reduce((n, i) => n + (LOOT[i as LootId]?.value ?? 0), 0) * TRADE), head = `<header class="heads"><p class="voice" aria-live="polite">${esc(d.said)}</p><button class="x" data-a="close" aria-label="Close">${ICON.close}</button></header>`;
  if (!d.open || !w || !k) return `<div class="inv make deal" role="dialog" aria-label="Shop">${head}<div class="pock shutup"><h2>Closed</h2><p>Something is close. It opens again later.</p><button class="stamp ink big prime" data-a="close">Close</button></div></div>`;
  const G = GEAR[k], own = d.gear[k], most = Math.min(w[1], 9, canBuy(d.share, own, k, w[2])), n = Math.max(1, Math.min(d.n, most)), why = !w[1] ? 'Sold out' : own >= G.max ? 'You cannot carry more' : d.share < w[2] ? `You need ${money(w[2] - d.share)} more` : '';
  return `<div class="inv make deal" role="dialog" aria-label="Shop">${head}<div class="pock book"><h3>Today<small>${d.van ? 'The van leaves later today' : d.night ? 'Prices are higher at night' : 'New things every morning'}</small></h3><div class="tiles">${d.list.map(([q, left, price]) => tile('dealpick', q, q === k, left ? money(price) : 'Gone', left ? `${left} left` : '', !left || d.share < price, pic)).join('')}</div></div>
    <div class="pock recipe"><div class="what">${pic(k)}<div><b>${esc(G.name)}</b><p>${esc(G.note)}</p></div></div><div class="facts"><div><span>Price</span><b>${money(w[2])}${G.gives > 1 ? ` for ${G.gives}` : ''}</b></div><div><span>You carry</span><b>${own} of ${G.max}</b></div><div><span>${'Your money'}</span><b>${money(d.share)}</b></div></div><div class="buy">${step('dealqty', k, String(n), n > 1, n < most, 'How many')}<button class="stamp big prime" data-a="deal" data-v="${k}" ${most ? '' : 'disabled'}>${why || `Buy ${amount(k, n) ? amount(k, n) + ' ' : ''}for ${money(w[2] * n)}`}</button></div>${loot ? `<button class="stamp ink big" data-a="dealloot">Sell what you carry for ${money(loot)}</button>` : ''}<p class="sub">${d.van ? 'It comes out of the hatch in a box. Pick it up.' : 'You pay with the money from this game.'}</p></div></div>`;
}
