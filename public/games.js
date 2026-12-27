(() => {
  const POINTS_KEY="paya_free_game_points_v1";
  let points=Number(localStorage.getItem(POINTS_KEY)||0);
  const $=id=>document.getElementById(id);
  const updatePoints=()=>{$("totalPoints").textContent=points.toLocaleString();localStorage.setItem(POINTS_KEY,String(points));};
  const award=n=>{points+=n;updatePoints();};
  updatePoints();
  $("resetPoints").addEventListener("click",()=>{if(confirm("Reset the game points saved on this device?")){points=0;updatePoints();}});
  $("spinButton").addEventListener("click",()=>{
    const button=$("spinButton"),wheel=$("spinWheel");
    if(button.disabled)return;
    button.disabled=true;wheel.classList.remove("spinning");wheel.style.transform="rotate(0deg)";
    const prize=[5,10,15,20,25,30][Math.floor(Math.random()*6)];
    requestAnimationFrame(()=>{wheel.classList.add("spinning");wheel.style.transform="rotate("+(1440+Math.floor(Math.random()*360)+prize*6)+"deg)";});
    setTimeout(()=>{award(prize);$("spinResult").textContent="You collected "+prize+" free points!";button.disabled=false;},3100);
  });
  let catalogue=[],songQuestion=null;
  async function loadSongs(){
    try{const response=await fetch("/api/songs");if(!response.ok)throw Error();const data=await response.json();catalogue=(data.songs||[]).filter(s=>s.title&&s.artist);newSongQuestion();}
    catch{$("songArtist").textContent="Song catalogue unavailable";$("songChoices").innerHTML='<p class="muted">Please try again later.</p>';}
  }
  function newSongQuestion(){
    if(catalogue.length<4){$("songArtist").textContent="More songs needed";$("songChoices").innerHTML='<p class="muted">The Paya catalogue needs at least four songs for this challenge.</p>';return;}
    songQuestion=catalogue[Math.floor(Math.random()*catalogue.length)];
    const options=[songQuestion,...catalogue.filter(s=>String(s.id)!==String(songQuestion.id)).sort(()=>Math.random()-.5).slice(0,3)].sort(()=>Math.random()-.5);
    $("songArtist").textContent=songQuestion.artist;
    $("songChoices").innerHTML=options.map(s=>'<button type="button" data-song="'+String(s.id).replace(/"/g,"&quot;")+'">'+escapeText(s.title)+'</button>').join("");
    $("songResult").textContent="";
    $("songChoices").querySelectorAll("button").forEach(btn=>btn.addEventListener("click",()=>{
      $("songChoices").querySelectorAll("button").forEach(b=>b.disabled=true);
      if(String(btn.dataset.song)===String(songQuestion.id)){award(10);btn.classList.add("selected");$("songResult").textContent="Correct! +10 points.";}
      else{$("songResult").textContent="Not quite. The song was "+songQuestion.title+". Try another question.";}
    }));
  }
  function escapeText(value){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
  $("nextSong").addEventListener("click",newSongQuestion);loadSongs();
  const questions=[
    {q:"Which instrument usually has black and white keys?",a:["Piano","Drum kit","Trumpet","Violin"],correct:0},
    {q:"What does a DJ commonly use to mix tracks?",a:["Turntables or DJ controller","Telescope","Microscope","Paintbrush"],correct:0},
    {q:"Which term means the speed of a song?",a:["Tempo","Cover art","Remix","Verse"],correct:0},
    {q:"Which part of a song is commonly repeated?",a:["Chorus","Bridge only","Intro silence","Outro fade"],correct:0}
  ];let qIndex=-1;
  function nextTrivia(){qIndex=(qIndex+1)%questions.length;const q=questions[qIndex];$("triviaCount").textContent="QUESTION "+(qIndex+1)+" OF "+questions.length;$("triviaQuestion").textContent=q.q;$("triviaChoices").innerHTML=q.a.map((a,i)=>'<button type="button" data-answer="'+i+'">'+a+'</button>').join("");$("triviaResult").textContent="";$("triviaChoices").querySelectorAll("button").forEach(b=>b.addEventListener("click",()=>{$("triviaChoices").querySelectorAll("button").forEach(x=>x.disabled=true);if(Number(b.dataset.answer)===q.correct){award(5);$("triviaResult").textContent="Correct! +5 points.";}else{$("triviaResult").textContent="Good try. The correct answer is "+q.a[q.correct]+".";}}));}
  $("nextTrivia").addEventListener("click",nextTrivia);nextTrivia();
  let prediction="";
  $("matchChoices").querySelectorAll("button").forEach(b=>b.addEventListener("click",()=>{prediction=b.dataset.pick;$("matchChoices").querySelectorAll("button").forEach(x=>x.classList.toggle("selected",x===b));$("submitPrediction").disabled=false;}));
  $("submitPrediction").addEventListener("click",()=>{if(!prediction)return;$("submitPrediction").disabled=true;if(prediction==="home"){award(5);$("predictionResult").textContent="Correct demo prediction! +5 points.";}else{$("predictionResult").textContent="Not this time. The demo result was Home team. No points were lost."; }prediction="";$("matchChoices").querySelectorAll("button").forEach(x=>x.classList.remove("selected"));});
})();