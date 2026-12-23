// Orthographic projection of rounded plates. Paint from the lowest face up.
export function startGate(canvas) {
  const c = canvas.getContext('2d')
  let width, height, scale
  function resize() {
    width = canvas.clientWidth
    height = canvas.clientHeight
    scale = Math.min(devicePixelRatio, 2)
    canvas.width = width * scale
    canvas.height = height * scale
  }
  resize()
  const gradient = (x,y,u,v,...colors) => {
    const g = c.createLinearGradient(x,y,u,v)
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
    return g
  }
  function rect(x,y,w,h,r,fill,stroke,weight=1) {
    c.beginPath()
    c.roundRect(x,y,w,h,r)
    if(fill){c.fillStyle=fill;c.fill()}
    if(stroke){c.lineWidth=weight;c.strokeStyle=stroke;c.stroke()}
  }
  return {resize, draw(p,t,mouseX,mouseY) {
    const index=Math.min(3,Math.floor(p))
    const f=p-index, ease=f*f*(3-2*f)
    const sample=(...a)=>a[index]+(a[index+1]-a[index])*ease
    const unit=scale*Math.min(width/690,height/740)
    c.setTransform(1,0,0,1,0,0)
    c.clearRect(0,0,canvas.width,canvas.height)
    c.setTransform(unit,0,0,unit,width*scale*.5,height*scale*.46)
    const angle=sample(-.65,-1.3,-2.24,-3.85,-5.45)+mouseX*.14+Math.sin(t*.55)*.033
    const tilt=sample(.52,.42,.69,.46,.71)+mouseY*.06
    const spacing=sample(100,135,50,111,33)
    const alert=sample(0,0,0,1,0)
    const ink=alert>.5?'#f34418':'#254cff'
    const rise=Math.sin(t*1.35)*6
    const shadow=c.createRadialGradient(0,0,0,0,0,315)
    shadow.addColorStop(0,'#173fb783')
    shadow.addColorStop(1,'#204eac00')
    c.save(); c.translate(0,208); c.scale(1,.38)
    rect(-320,-320,640,640,0,shadow);c.restore()
    // Registration marks and orbit around the assembly.
    c.save()
    c.scale(1,tilt)
    for(let n=0;n<144;n++){
      c.rotate(Math.PI/72)
      rect(326,0,n%6?4:13,1.5,0,'#5674ba60')
    }
    for(let i=0;i<3;i++){
      c.beginPath();c.arc(0,0,309+i*55,0,Math.PI*2)
      c.strokeStyle='#7696da45';c.stroke()
      c.save();c.rotate(t*.28+i*2.1+p)
      rect(304+i*55,-8,10,16,6,ink);c.restore()
    }
    c.restore()
    for(let i=0;i<4;i++){
      const y=(1.5-i)*spacing+rise+Math.sin(t*1.35+i)*3+(i===3?alert*-22:0)
      const x=(i===3?alert*50:0)
      const a=angle+sample(0,.18,0,-.09,0)*i
      const face=(dy)=>{
        c.save();c.translate(x,y+dy);c.scale(1,tilt);c.rotate(a)
      }
      const solid=i===1
      const edge=solid?gradient(-230,0,240,0,'#06109c','#446eff','#0717bd','#637dff','#0313bf'):
        gradient(-240,0,240,0,'#527bd4','#eefaff','#90aeef','#fff','#698cff','#eafdff','#7294e4')
      const thick=solid?26:12
      c.save()
      c.beginPath()
      c.rect(-500,-500,1000,1000)
      face(0)
      c.roundRect(-180,-180,360,360,30)
      c.restore()
      c.clip("evenodd")
      for(let j=thick;j>0;j-=2){
        face(j)
        rect(-180,-180,360,360,30,edge,j===thick?'#617adc':null)
        c.restore()
      }
      c.restore()
      face(0)
      const glass=gradient(-165,-175,155,185,'#fff9','#a8caff85','#f5fcffbc','#aac4ff99','#ffffffdb')

      rect(-180,-180,360,360,30,solid?gradient(-170,-180,180,180,ink,'#102de7','#688aff'):glass,'white',3)
      rect(-171,-171,342,342,24,null,solid?'#ffffff70':'#7696de',1)
      for(const dx of [-1,1]) for(const dy of [-1,1]){
        c.save();c.scale(dx,dy)
        rect(142,142,12,12,6,'#4d6ec6','white',2)
        for(let k=0;k<10;k++){
          rect(112-k*10,148,4,k%3?9:15,1,solid?'#c9d9ff':'#557bd69c')
          rect(148,112-k*10,k%3?9:15,4,1,solid?'#c9d9ff':'#557bd69c')
        }
        c.restore()
      }
      if(i===3){
        c.rotate(-a)
        c.scale(1,1/Math.sqrt(tilt))
        c.lineJoin='round';c.lineCap='round';c.lineWidth=14;c.strokeStyle=ink
        if(p<.5){
          for(let k=0;k<3;k++){
            c.beginPath();c.moveTo(-79,-30+k*36);c.lineTo(0,8+k*36);c.lineTo(79,-30+k*36)
            if(!k){c.lineTo(0,-68);c.closePath();c.fillStyle=ink;c.fill()}
            c.stroke()
          }
        }else if(p<1.5){
          for(let k=0;k<3;k++)rect(-75,-48+k*40,k===2?93:150,16,8,ink)
        }else{
          c.beginPath()
          if(alert>.5){c.moveTo(-48,-48);c.lineTo(48,48);c.moveTo(-48,48);c.lineTo(48,-48)}
          else{c.moveTo(-63,0);c.lineTo(-14,48);c.lineTo(68,-52)}
          c.stroke()
        }
      }
      c.restore()
    }
  }}
}
