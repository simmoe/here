// Rutesidens samtale (Simon 20.12.2026): a small shared room for Simon, Anna and Kim at the bottom of a route page.
// Usage: <section class="samtale" data-slug="husjagt-ae7k"></section> + <script type="module" src="/rute/samtale.js?v=1">.
// Firestore (default): here_rute_samtale/<slug>/beskeder/<id> = {fra: 'simon'|'anna'|'kim', tekst, tid}. The page reads
// and adds Simon's and Anna's messages; Kim writes with the admin SDK (personal-assistant scripts/rute.mjs). No login:
// the page's address is the secret. Only the chosen name is kept on the device (localStorage), never the messages.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js';
import { getFirestore, collection, query, orderBy, limit, onSnapshot, addDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js';

const config = {
	apiKey: 'AIzaSyDU1QQ5IOx65YauKjemsexCpfgNBblrQRc',
	authDomain: 'p5-firebase-eebc1.firebaseapp.com',
	projectId: 'p5-firebase-eebc1',
	storageBucket: 'p5-firebase-eebc1.appspot.com',
	messagingSenderId: '757530790495',
	appId: '1:757530790495:web:3b63a4a12d2afdad97e9ea'
};
const NAVN = { simon: 'Simon', anna: 'Anna', kim: 'Kim' };
const MAX = 2000;
const NOEGLE = 'rute-samtale-afsender';

const el = document.querySelector('section.samtale[data-slug]');
if (el) start(el);

function start(el) {
	const slug = el.dataset.slug;
	el.innerHTML = `<h2>Samtale</h2>
<p class="s-sub">Simon, Anna og Kim. Kim læser med og svarer her.</p>
<ol class="s-traad" aria-live="polite"></ol>
<p class="s-status" hidden></p>
<form class="s-form">
 <div class="s-hvem" role="group" aria-label="Hvem skriver?"><span>Jeg er</span>
  <button type="button" data-fra="simon">Simon</button><button type="button" data-fra="anna">Anna</button></div>
 <textarea rows="2" maxlength="${MAX}" placeholder="Skriv en besked …" aria-label="Besked"></textarea>
 <button type="submit" class="btn">Send</button>
</form>`;
	const traad = el.querySelector('.s-traad');
	const status = el.querySelector('.s-status');
	const form = el.querySelector('.s-form');
	const felt = form.querySelector('textarea');
	const send = form.querySelector('[type=submit]');
	let fra = null;
	try { fra = localStorage.getItem(NOEGLE); } catch {}
	if (!NAVN[fra] || fra === 'kim') fra = null;
	const vis = (tekst) => { status.textContent = tekst || ''; status.hidden = !tekst; };
	const opdaterHvem = () => {
		form.querySelectorAll('[data-fra]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.fra === fra)));
		send.disabled = !fra;
		felt.placeholder = fra ? `Skriv som ${NAVN[fra]} …` : 'Vælg først, hvem du er';
	};
	form.querySelectorAll('[data-fra]').forEach((b) => (b.onclick = () => {
		fra = b.dataset.fra;
		try { localStorage.setItem(NOEGLE, fra); } catch {}
		opdaterHvem();
		felt.focus();
	}));
	opdaterHvem();

	let db;
	try { db = getFirestore(initializeApp(config, 'rute-samtale')); } catch { ikkeKlar(); return; }
	const ref = collection(db, 'here_rute_samtale', slug, 'beskeder');
	onSnapshot(query(ref, orderBy('tid'), limit(300)), (snap) => {
		const nederst = traad.scrollHeight - traad.scrollTop - traad.clientHeight < 40;
		traad.innerHTML = snap.docs.map((d) => besked(d.data({ serverTimestamps: 'estimate' }))).join('')
			|| '<li class="s-tom">Ingen beskeder endnu.</li>';
		if (nederst || !traad.dataset.vist) traad.scrollTop = traad.scrollHeight;
		traad.dataset.vist = '1';
	}, ikkeKlar);

	function ikkeKlar() {
		traad.innerHTML = '';
		form.hidden = true;
		vis('Samtalen er ikke klar endnu.');
	}

	felt.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) form.requestSubmit(); });
	form.addEventListener('submit', async (e) => {
		e.preventDefault();
		const tekst = felt.value.trim();
		if (!fra || !tekst) return;
		send.disabled = true;
		vis('');
		try {
			await addDoc(ref, { fra, tekst: tekst.slice(0, MAX), tid: serverTimestamp() });
			felt.value = '';
			traad.scrollTop = traad.scrollHeight;
		} catch {
			vis('Beskeden blev ikke sendt. Prøv igen.');
		} finally {
			send.disabled = !fra;
		}
	});
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const DAG = new Intl.DateTimeFormat('da-DK', { timeZone: 'Europe/Copenhagen', weekday: 'short', day: 'numeric', month: 'numeric' });
const KL = new Intl.DateTimeFormat('da-DK', { timeZone: 'Europe/Copenhagen', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
function naar(t) {
	const d = t?.toDate ? t.toDate() : null;
	if (!d) return '';
	const kl = `kl. ${KL.format(d).replace(':', '.')}`;
	if (DAG.format(d) === DAG.format(new Date())) return kl;
	const x = Object.fromEntries(DAG.formatToParts(d).map((p) => [p.type, p.value]));
	return `${x.weekday} ${x.day}.${x.month}. ${kl}`;
}
function besked(b) {
	const hvem = NAVN[b.fra] ?? '?';
	return `<li class="s-b${b.fra === 'kim' ? ' s-kim' : ''}"><p class="s-meta"><b>${hvem}</b> <time>${esc(naar(b.tid))}</time></p><p class="s-tekst">${esc(b.tekst ?? '')}</p></li>`;
}
