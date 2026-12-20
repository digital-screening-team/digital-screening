(()=>{
 const main=document.querySelector('#main');
 const relief=()=>'<div class="atlas-relief"><img src="assets/relief.svg" alt="" width="760" height="640"></div>';
 function enhance(){
  const hero=main.querySelector('.open-hero');
  if(hero&&!hero.dataset.atlas){
   hero.dataset.atlas='true';
   hero.querySelector('.landscape-scene').innerHTML=relief();
   hero.querySelector('.landscape-caption').textContent='Личный атлас · открытый ход';
  }
  main.querySelectorAll('.home-tools a').forEach((a,i)=>{a.dataset.tool=['scale','ius','kit'][i];});
  main.querySelectorAll('.record-rating small').forEach(el=>{el.textContent='/10';});
  main.querySelectorAll('a[href="../index.html"]').forEach(el=>{el.href='https://digital-screening-team.github.io/digital-screening/';});
 }
 new MutationObserver(enhance).observe(main,{childList:true});
 enhance();
})();
