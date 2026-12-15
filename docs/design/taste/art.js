// Original, offline stand-ins for the four 16:9 covers. No player or remote assets.
function paint(canvas) {
  const c = canvas.getContext('2d')
  canvas.width = 1280
  canvas.height = 720
  c.scale(2, 2)
  const {sin, cos, PI} = Math
  let seed = 231
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const wash = (x, y, xx, yy, ...colors) => {
    const g = c.createLinearGradient(x,y,xx,yy)
    colors.forEach((color,i) => g.addColorStop(i/(colors.length-1),color))
    return g
  }
  const box = (ink,x=0,y=0,w=640,h=360) => {
    c.fillStyle = ink
    c.fillRect(x,y,w,h)
  }
  const orb = (x,y,r,ink) => {
    c.beginPath()
    c.arc(x,y,r,0,2*PI)
    c.fillStyle = ink
    c.fill()
  }
  switch (canvas.dataset.art) {
    case 'full': {
      box(wash(0,0,0,300,'#130f26','#772046','#eb5631','#ffd56e'))
      for(let i=0;i<230;i++) orb(rand()*640, rand()*185, rand()*.82, '#ffe7b5aa')
      const sun = wash(0,55,0,295,'#fff8c4','#ffab4a','#ff4638')
      orb(390,197,138,sun)
      for(let i=0;i<86;i++) {
        c.beginPath()
        for(let x=0;x<650;x+=2) {
          const y=202+i*2.9+31*sin(x*.012+i*.043)+22*cos(x*.018-1.8+i*.038)+4*sin(x*.04+i*.02)
          c.lineTo(x,y)
        }
        c.lineTo(644,400)
        c.lineTo(0,400)
        c.fillStyle='#1a1025'
        c.fill()
        c.lineWidth=.88
        c.strokeStyle=wash(0,0,620,0,'#884061','#ff6041','#ffd878','#fc6245','#9f3c57')
        c.stroke()
      }
      break
    }
    case 'parts': {
      box(wash(0,360,580,15,'#100c24','#1b205b','#466be0'))
      c.translate(344,166)
      c.rotate(-.39)
      for(let i=0;i<125;i++){
        const v=i/124
        c.beginPath()
        c.ellipse(-218+436*v,35*cos(PI*2*v),74+35*sin(2*v*PI),182,.28+PI*v,0,2*PI)
        c.lineWidth=1.4
        c.strokeStyle=wash(-225,150,215,-140,'#6954ff','#9ecaff','#d4f8ff','#66f3ee')
        c.stroke()
      }
      break
    }
    case 'pass': {
      box(wash(0,0,475,325,'#702b23','#ff7933','#fcb353'))
      orb(398,145,78,'#fff1a7')
      c.fillStyle='#612821'
      c.beginPath()
      c.moveTo(0,200)
      c.lineTo(260,145)
      c.lineTo(425,360)
      c.lineTo(0,360)
      c.fill()
      for(let i=0;i<19;i++) box('#21182a',0,210+i*9,260+i*13,175)
      c.fillStyle='#201729'
      c.beginPath()
      c.moveTo(550,110)
      c.lineTo(640,65)
      c.lineTo(640,360)
      c.lineTo(315,360)
      c.fill()
      for(let i=0;i<11;i++) box('#201729',i*79-15,0,24,360)
      break
    }
    case 'tools': {
      box(wash(0,0,530,340,'#092832','#12665d','#01171e'))
      c.translate(345,175)
      for(let i=0;i<4;i++) {
        c.rotate(PI/2)
        for(let j=0;j<48;j++) {
          c.beginPath()
          c.ellipse(94,0,42+j*2.8,44+j*1.68,j*.012,0,PI*2)
          c.lineWidth=1.45
          c.strokeStyle=wash(0,0,200,0,'#2dc6ad','#bef7bc','#fff7ba')
          c.stroke()
        }
      }
    }
  }
  const frame=c.getImageData(0,0,1280,720)
  for(let i=0;i<frame.data.length;i+=4) {
    const noise=(rand()-.5)*22
    for(let j=0;j<3;j++) frame.data[i+j]+=noise
  }
  c.putImageData(frame,0,0)
}
