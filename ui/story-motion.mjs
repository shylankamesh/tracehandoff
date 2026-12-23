import {startGate} from './gate-world.mjs'
export function startStory(story){
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const gate=startGate(story.querySelector('canvas'))
  const beats=[...story.querySelectorAll('.beat')]
  const links=[...story.querySelectorAll('.rail a')]
  let frame, visible=false, last=0, elapsed=0, x=0,y=0,dx=0,dy=0
  function request(){
    if(visible && !frame && !document.hidden) frame=requestAnimationFrame(render)
  }
  function render(now){
    frame=0
    const still=reduced.matches
    const dt=Math.min(50,now-last)
    last=now
    const center=(innerHeight+document.getElementById('top').offsetHeight)/2
    const distances=beats.map(b=>{
      const r=b.getBoundingClientRect()
      return r.top+r.height/2-center
    })
    let p=0
    for(let i=1;i<beats.length;i++)
      p+=Math.min(1,Math.max(0,-distances[i-1]/(distances[i]-distances[i-1])))
    const active=Math.round(p)
    links.forEach((a,i)=>{
      if(i===active && !a.hasAttribute('aria-current')) a.setAttribute('aria-current','step')
      if(i!==active && a.hasAttribute('aria-current')) a.removeAttribute('aria-current')
    })
    if(innerWidth<=740) story.querySelector(".stage").style.opacity=Math.max(0,1-Math.max(0,p-active,active-p-.12)*6)
    else story.querySelector(".stage").style.opacity=1
    if(!still){
      elapsed+=dt/1000
      const blend=1-Math.exp(-dt/160)
      x+=(dx-x)*blend;y+=(dy-y)*blend
    }
    gate.draw(still?active:p,still?0:elapsed,still?0:x,still?0:y)
    if(!still) request()
  }
  story.addEventListener('pointermove',e=>{
    if(e.pointerType==='mouse'){dx=e.clientX/innerWidth-.5;dy=e.clientY/innerHeight-.5}
  })
  new ResizeObserver(()=>{gate.resize();request()}).observe(story.querySelector('canvas'))
  new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting
    if(visible)request()
    else {cancelAnimationFrame(frame);frame=0}
  }).observe(story)
  addEventListener('scroll',request,{passive:true})
  reduced.addEventListener('change',request)
  document.addEventListener('visibilitychange',request)
}
