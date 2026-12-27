(() => {
"use strict";
const $=id=>document.getElementById(id);
const KEY="paya_games_demo_wallet_v1", POINTS_KEY="paya_free_game_points_v1";
const AUTH_TOKEN_KEY="paya_token";
async function saveGameScore(game_key,score,metadata={}) {
 const auth=localStorage.getItem(AUTH_TOKEN_KEY)||"";
 if(!auth)return;
 try {
  const response=await fetch("/api/wallet/games/score",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+auth},body:JSON.stringify({game_key,score,metadata})});
  if(!response.ok){const body=await response.json().catch(()=>({}));if(response.status!==409)console.warn("Paya game score was not saved:",body.error||response.status);}
 } catch(error){console.warn("Paya game score could not be saved.",error);}
}
async function loadSavedGameProfile(){
 const auth=localStorage.getItem(AUTH_TOKEN_KEY)||"";
 if(!auth)return;
 try{const r=await fetch("/api/wallet/games/me",{headers:{Authorization:"Bearer "+auth}});if(!r.ok)return;const d=await r.json();if(d.profile&&Number.isFinite(Number(d.profile.total_free_points))){points=Number(d.profile.total_free_points);updatePoints();}const panel=document.getElementById("savedGameAccount");if(panel)panel.textContent="Saved game account · "+Number(d.profile?.games_played||0)+" games played · "+(d.scores||[]).length+" recent scores.";}catch{}
}
const currencies=[
 ["UGX","Ugandan Shilling"],["KES","Kenyan Shilling"],["TZS","Tanzanian Shilling"],["RWF","Rwandan Franc"],["NGN","Nigerian Naira"],["GHS","Ghanaian Cedi"],["ZAR","South African Rand"],["USD","US Dollar"],["GBP","British Pound"],["EUR","Euro"],["CAD","Canadian Dollar"],["AUD","Australian Dollar"],["NZD","New Zealand Dollar"],["INR","Indian Rupee"],["PKR","Pakistani Rupee"],["BDT","Bangladeshi Taka"],["AED","UAE Dirham"],["SAR","Saudi Riyal"],["QAR","Qatari Riyal"],["JPY","Japanese Yen"],["CNY","Chinese Yuan"],["HKD","Hong Kong Dollar"],["SGD","Singapore Dollar"],["MYR","Malaysian Ringgit"],["IDR","Indonesian Rupiah"],["PHP","Philippine Peso"],["THB","Thai Baht"],["TRY","Turkish Lira"],["CHF","Swiss Franc"],["SEK","Swedish Krona"],["NOK","Norwegian Krone"],["DKK","Danish Krone"],["BRL","Brazilian Real"],["MXN","Mexican Peso"],["XOF","West African CFA Franc"],["XAF","Central African CFA Franc"]
];
let state;try{state=JSON.parse(localStorage.getItem(KEY)||"{}")}catch{state={}}
if(!state.balances)state.balances={};if(!Array.isArray(state.history))state.history=[];
let currency=currencies.some(c=>c[0]===state.currency)?state.currency:"UGX";
let points=Number(localStorage.getItem(POINTS_KEY)||0);
const money=n=>{try{return new Intl.NumberFormat(undefined,{style:"currency",currency,maximumFractionDigits:2}).format(n)}catch{return currency+" "+Number(n).toFixed(2)}};
const balance=()=>Number(state.balances[currency]||0);
function save(){state.currency=currency;localStorage.setItem(KEY,JSON.stringify(state));}
function log(message){state.history.unshift({message,currency,at:new Date().toLocaleString()});state.history=state.history.slice(0,20);save();renderHistory();}
function renderWallet(){$("cashBalance").textContent=money(balance());$("currencyName").textContent=currencies.find(c=>c[0]===currency)?.[1]||currency;renderHistory();}
function renderHistory(){$("demoHistory").innerHTML=state.history.length?state.history.map(x=>"<li>"+escapeText(x.message)+" <small>"+escapeText(x.currency)+" · "+escapeText(x.at)+"</small></li>").join(""):"<li>No demo activity yet.</li>";}
function setBalance(n){state.balances[currency]=Math.round(n*100)/100;save();renderWallet();}
function amount(id){const n=Number($(id).value);return Number.isFinite(n)&&n>0&&n<=100000000?n:0;}
function notify(id,msg){$(id).textContent=msg;}
function debit(n){if(!n||balance()<n)return false;setBalance(balance()-n);return true;}
function credit(n){setBalance(balance()+n);}
function updatePoints(){$("totalPoints").textContent=points.toLocaleString();localStorage.setItem(POINTS_KEY,String(points));}
function award(n){points+=n;updatePoints();}
function escapeText(v){return String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
currencies.forEach(([code,name])=>{const o=document.createElement("option");o.value=code;o.textContent=code+" — "+name;$("currencySelect").appendChild(o);});
$("currencySelect").value=currency;$("currencySelect").addEventListener("change",e=>{currency=e.target.value;save();renderWallet();notify("walletMessage","Showing your "+currency+" demo wallet. Each currency has a separate simulated balance.");});
$("demoDeposit").addEventListener("click",()=>{const n=amount("demoAmount");if(!n)return notify("walletMessage","Enter a valid demo deposit amount.");credit(n);log("Demo deposit added: "+money(n));notify("walletMessage","Demo deposit successful. No real payment was made.");});
$("demoWithdraw").addEventListener("click",()=>{const n=amount("demoAmount");if(!n)return notify("walletMessage","Enter a valid demo withdrawal amount.");if(!debit(n))return notify("walletMessage","Insufficient demo balance for this simulated withdrawal.");log("Demo withdrawal request: "+money(n));notify("walletMessage","Demo withdrawal request recorded locally. No money was sent.");});
$("resetPoints").addEventListener("click",()=>{if(confirm("Reset free points on this device?")){points=0;updatePoints();}});
renderWallet();updatePoints();
$("spinButton").addEventListener("click",()=>{const stake=amount("spinStake");if(!stake)return notify("spinResult","Enter a valid demo stake.");if(!debit(stake))return notify("spinResult","Insufficient demo balance. Add demo funds first.");const btn=$("spinButton"),wheel=$("spinWheel");btn.disabled=true;wheel.classList.remove("spinning");wheel.style.transform="rotate(0deg)";const outcomes=[0,0,0.5,1,1.5,2,3],mult=outcomes[Math.floor(Math.random()*outcomes.length)];requestAnimationFrame(()=>{wheel.classList.add("spinning");wheel.style.transform="rotate("+(1440+Math.floor(Math.random()*360))+"deg)";});setTimeout(()=>{const returned=stake*mult;if(returned)credit(returned);const net=returned-stake;const message=mult===0?"No prize this time. You lost "+money(stake)+".": "You won "+money(returned)+" back ("+(net>=0?"+":"")+money(net)+" net).";notify("spinResult",message+" Demo only.");log("Spin: stake "+money(stake)+", return "+money(returned));btn.disabled=false;},3100);});
let catalogue=[],songQuestion=null,songAnswered=false;
async function loadSongs(){try{const r=await fetch("/api/songs");if(!r.ok)throw Error();const data=await r.json();const rows=Array.isArray(data)?data:(Array.isArray(data.songs)?data.songs:Array.isArray(data.data)?data.data:[]);catalogue=rows.filter(s=>s&&s.title&&s.artist);newSongQuestion();}catch{$("songArtist").textContent="Song catalogue unavailable";$("songChoices").innerHTML='<p class="muted">Try again later.</p>';}}
function newSongQuestion(){songAnswered=false;if(catalogue.length<4){$("songArtist").textContent="More songs needed";$("songChoices").innerHTML='<p class="muted">At least four songs are needed.</p>';return;}songQuestion=catalogue[Math.floor(Math.random()*catalogue.length)];const opts=[songQuestion,...catalogue.filter(s=>String(s.id)!==String(songQuestion.id)).sort(()=>Math.random()-.5).slice(0,3)].sort(()=>Math.random()-.5);$("songArtist").textContent=songQuestion.artist;$("songChoices").innerHTML=opts.map(s=>'<button type="button" data-song="'+escapeText(s.id)+'">'+escapeText(s.title)+'</button>').join("");$("songResult").textContent="Choose the correct song. The demo entry fee is charged when you answer."; $("songChoices").querySelectorAll("button").forEach(b=>b.addEventListener("click",()=>{if(songAnswered)return;const stake=amount("songStake");if(!stake)return notify("songResult","Enter a valid demo entry fee.");if(!debit(stake))return notify("songResult","Insufficient demo balance.");songAnswered=true;$("songChoices").querySelectorAll("button").forEach(x=>x.disabled=true);if(String(b.dataset.song)===String(songQuestion.id)){const prize=stake*3;credit(prize);b.classList.add("selected");notify("songResult","Correct! Demo prize returned: "+money(prize)+". Net gain: "+money(prize-stake)+".");log("Guess the Song: entry "+money(stake)+", demo prize "+money(prize));}else{notify("songResult","Incorrect. You lost the demo entry fee of "+money(stake)+". Correct answer: "+songQuestion.title+".");log("Guess the Song: lost demo entry "+money(stake));}}));}
$("nextSong").addEventListener("click",newSongQuestion);loadSongs();
const questions=[{q:"Which instrument usually has black and white keys?",a:["Piano","Drum kit","Trumpet","Violin"],c:0},{q:"What does a DJ commonly use to mix tracks?",a:["Turntables or DJ controller","Telescope","Microscope","Paintbrush"],c:0},{q:"Which term means the speed of a song?",a:["Tempo","Cover art","Remix","Verse"],c:0},{q:"Which part of a song is commonly repeated?",a:["Chorus","Bridge only","Intro silence","Outro fade"],c:0},{q:"Which tool captures a singer's voice?",a:["Microphone","Amplifier only","Speaker stand","Metronome"],c:0}];let qi=-1,quizAnswered=false;
function nextTrivia(){qi=(qi+1)%questions.length;quizAnswered=false;const q=questions[qi];$("triviaCount").textContent="QUESTION "+(qi+1)+" OF "+questions.length;$("triviaQuestion").textContent=q.q;$("triviaChoices").innerHTML=q.a.map((a,i)=>'<button type="button" data-answer="'+i+'">'+a+'</button>').join("");$("triviaResult").textContent="Choose an answer. The demo entry fee is charged when you answer.";$("triviaChoices").querySelectorAll("button").forEach(b=>b.addEventListener("click",()=>{if(quizAnswered)return;const stake=amount("quizStake");if(!stake)return notify("triviaResult","Enter a valid demo entry fee.");if(!debit(stake))return notify("triviaResult","Insufficient demo balance.");quizAnswered=true;$("triviaChoices").querySelectorAll("button").forEach(x=>x.disabled=true);if(Number(b.dataset.answer)===q.c){const prize=stake*2.5;credit(prize);b.classList.add("selected");notify("triviaResult","Correct! Demo prize: "+money(prize)+". Net gain: "+money(prize-stake)+".");log("Music Quiz: entry "+money(stake)+", demo prize "+money(prize));}else{notify("triviaResult","Incorrect. You lost the demo entry fee of "+money(stake)+". Correct answer: "+q.a[q.c]+".");log("Music Quiz: lost demo entry "+money(stake));}}));}
$("nextTrivia").addEventListener("click",nextTrivia);nextTrivia();
let prediction="";$("matchChoices").querySelectorAll("button").forEach(b=>b.addEventListener("click",()=>{prediction=b.dataset.pick;$("matchChoices").querySelectorAll("button").forEach(x=>x.classList.toggle("selected",x===b));$("submitPrediction").disabled=false;}));
$("submitPrediction").addEventListener("click",()=>{const stake=amount("matchStake");if(!prediction)return;if(!stake)return notify("predictionResult","Enter a valid demo stake.");if(!debit(stake))return notify("predictionResult","Insufficient demo balance.");$("submitPrediction").disabled=true;if(prediction==="home"){const prize=stake*2;credit(prize);notify("predictionResult","Correct demo prediction! Demo return: "+money(prize)+".");log("Match Predictor: stake "+money(stake)+", demo return "+money(prize));}else{notify("predictionResult","Not this time. You lost "+money(stake)+" demo cash. The fictional result was Home team.");log("Match Predictor: lost demo stake "+money(stake));}prediction="";$("matchChoices").querySelectorAll("button").forEach(x=>x.classList.remove("selected"));});

/* Memory match — free points only. */
const memorySymbols=["♫","♪","♬","♩","🎧","🎤","🎹","🥁"];
let memoryCards=[],memoryOpen=[],memoryMatched=0,memoryLocked=false;
function startMemory(){memoryCards=[...memorySymbols.slice(0,6),...memorySymbols.slice(0,6)].sort(()=>Math.random()-.5);memoryOpen=[];memoryMatched=0;memoryLocked=false;renderMemory();notify("memoryResult","Find all six matching pairs.");}
function renderMemory(){$("memoryBoard").innerHTML=memoryCards.map((v,i)=>{const visible=memoryOpen.includes(i)||memoryCards[i]===null;return '<button type="button" class="memory-tile'+(visible?' revealed':'')+'" data-index="'+i+'" aria-label="'+(visible?v:"Hidden tile")+'">'+(visible?(v||"✓"):"?")+'</button>';}).join("");$("memoryBoard").querySelectorAll("button").forEach(b=>b.addEventListener("click",()=>flipMemory(Number(b.dataset.index))));}
function flipMemory(i){if(memoryLocked||memoryOpen.includes(i)||memoryCards[i]===null)return;memoryOpen.push(i);renderMemory();if(memoryOpen.length===2){const [a,b]=memoryOpen;if(memoryCards[a]===memoryCards[b]){memoryCards[a]=null;memoryCards[b]=null;memoryMatched+=1;memoryOpen=[];if(memoryMatched===6){award(30);notify("memoryResult","You matched every pair! +30 free points.");saveGameScore("memory_match",6,{matched_pairs:6});}else notify("memoryResult","Good match. Keep going!");renderMemory();}else{memoryLocked=true;setTimeout(()=>{memoryOpen=[];memoryLocked=false;renderMemory();},750);}}}
$("memoryRestart").addEventListener("click",startMemory);startMemory();

/* Beat Tap — timing score, no stake or cash value. */
let beatActive=false,beatTimes=[],beatTimer=null;
$("beatStart").addEventListener("click",()=>{clearTimeout(beatTimer);beatActive=true;beatTimes=[];$("beatScore").textContent="0";$("beatTap").disabled=false;$("beatStart").disabled=true;notify("beatResult","Round started. Tap steadily for 15 seconds.");beatTimer=setTimeout(()=>{beatActive=false;$("beatTap").disabled=true;$("beatStart").disabled=false;const score=beatTimes.length;const bonus=Math.min(40,Math.floor(score/2));if(score>=8){award(bonus);saveGameScore("beat_tap",Math.min(80,score),{duration_seconds:15,points_awarded:bonus});}notify("beatResult","Round complete: "+score+" taps. "+(score>=8?"You earned "+bonus+" free points!":"Try again to earn points."));},15000);});
$("beatTap").addEventListener("click",()=>{if(!beatActive)return;const now=Date.now();beatTimes.push(now);let accurate=0;if(beatTimes.length>1){const gap=now-beatTimes[beatTimes.length-2];accurate=Math.abs(gap-500)<=180?1:0;}$("beatScore").textContent=String(beatTimes.length);if(accurate)notify("beatResult","On beat! Keep the rhythm.");});

/* Word scramble. */
const musicWords=["MELODY","RHYTHM","GUITAR","PIANO","DANCE","SINGER","CHORUS","TEMPO","RECORD","STUDIO","REMIX","HARMONY"];
let scrambleWord="",scrambleDone=false;
function newScramble(){scrambleWord=musicWords[Math.floor(Math.random()*musicWords.length)];let chars=scrambleWord.split("");for(let i=chars.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[chars[i],chars[j]]=[chars[j],chars[i]];}if(chars.join("")===scrambleWord)chars.reverse();scrambleDone=false;$("scrambleLetters").textContent=chars.join("  ");$("scrambleAnswer").value="";notify("scrambleResult","Solve the word to earn 10 free points.");}
$("scrambleSubmit").addEventListener("click",()=>{if(scrambleDone)return;const guess=$("scrambleAnswer").value.trim().toUpperCase();if(guess===scrambleWord){scrambleDone=true;award(10);saveGameScore("word_scramble",1,{word:scrambleWord});notify("scrambleResult","Correct! +10 free points.");}else notify("scrambleResult","Not quite. Try again.");});
$("scrambleNext").addEventListener("click",newScramble);newScramble();

/* Daily challenge, once per local calendar day on this device. */
const dailyQs=[
{q:"Which musical term describes the speed of a song?",a:["Tempo","Harmony","Lyrics","Bridge"],c:0},
{q:"Which instrument is commonly played with a bow?",a:["Violin","Drum kit","Piano","Flute"],c:0},
{q:"What is a group of lines in a song called?",a:["Verse","Volume","Playlist","Bass"],c:0},
{q:"Which device is used to record vocals?",a:["Microphone","Turntable","Speaker","Mixer desk"],c:0},
{q:"What do we call a new version of an existing song?",a:["Remix","Silence","Encore","Scale"],c:0},
{q:"Which part of a song is usually repeated?",a:["Chorus","Bridge","Intro","Solo"],c:0},
{q:"What does BPM measure in music?",a:["Beats per minute","Bass per melody","Bars per mix","Volume per meter"],c:0}
];
const todayKey=new Date().toISOString().slice(0,10),dailyKey="paya_daily_challenge_"+todayKey;
const dailyIndex=Math.floor(Date.UTC(new Date().getFullYear(),new Date().getMonth(),new Date().getDate())/86400000)%dailyQs.length;
const dq=dailyQs[dailyIndex];$("dailyDate").textContent="DAILY QUESTION · "+todayKey;$("dailyQuestion").textContent=dq.q;
const dailyDone=localStorage.getItem(dailyKey);
if(dailyDone){$("dailyChoices").innerHTML="";notify("dailyResult","Today's free challenge has already been completed on this device.");}
else{$("dailyChoices").innerHTML=dq.a.map((a,i)=>'<button type="button" data-daily="'+i+'">'+escapeText(a)+'</button>').join("");$("dailyChoices").querySelectorAll("button").forEach(b=>b.addEventListener("click",()=>{if(localStorage.getItem(dailyKey))return;localStorage.setItem(dailyKey,"1");$("dailyChoices").querySelectorAll("button").forEach(x=>x.disabled=true);if(Number(b.dataset.daily)===dq.c){award(20);saveGameScore("daily_challenge",1,{daily_date:todayKey,question_index:dailyIndex});b.classList.add("selected");notify("dailyResult","Correct! +20 free points. Come back tomorrow.");}else{saveGameScore("daily_challenge",0,{daily_date:todayKey,question_index:dailyIndex});notify("dailyResult","Good try. The correct answer is "+dq.a[dq.c]+". Come back tomorrow.");}}));}
loadSavedGameProfile();
})();