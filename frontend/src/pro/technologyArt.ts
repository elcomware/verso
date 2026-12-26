// Original sample product screens, drawn once per requested variant. Embed the
// result in the project so it also opens offline on a different device.
const images = new Map<number, string>()
export function technologyArt(index: number) {
  const stored = images.get(index)
  if (stored) return stored
  const canvas = document.createElement('canvas')
  canvas.width = 1600
  canvas.height = 2000
  const c = canvas.getContext('2d')!
  const colors = ['#85e3f5', '#b0afff', '#81eed3']
  const accent = colors[index]
  const bg = c.createRadialGradient(1080, 420, 0, 850, 620, 1270)
  bg.addColorStop(0, ['#265575', '#484181', '#235d62'][index])
  bg.addColorStop(1, '#071425')
  c.fillStyle = bg
  c.fillRect(0, 0, 1600, 2000)
  function line(points: number[][], color: string, width = 2) {
    c.beginPath()
    for (const [x, y] of points) c.lineTo(x, y)
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke()
  }
  function label(value: string, x: number, y: number, size: number, color = '#b8c7dd', weight = 500) {
    c.font = weight + ' ' + size + 'px sans-serif'
    c.fillStyle = color
    c.fillText(value, x, y)
  }
  // A fine mesh continues above and below the screen in portrait crops.
  for (let i = 0; i < 42; i++) {
    const points: number[][] = []
    for (let x = -8; x < 1620; x += 8)
      points.push([
        x,
        540 + i * 22 + 210 * Math.sin(x / 364 + i / 18 + index) + 145 * Math.cos(x / 190 - i / 33),
      ])
    line(points, accent + '39')
  }
  c.fillStyle = '#d9ecff35'
  for (let y = 0; y < 2000; y += 48) for (let x = 0; x < 1600; x += 48) c.fillRect(x, y, 3, 3)
  // Stay inside the centre crop of the landscape frames as well.
  c.save()
  c.translate(0, 575)
  c.beginPath()
  c.moveTo(160, 0)
  c.arcTo(1456, 0, 1456, 680, 40)
  c.arcTo(1456, 680, 144, 680, 40)
  c.arcTo(144, 680, 144, 0, 40)
  c.arcTo(144, 0, 1456, 0, 40)
  c.closePath()
  c.shadowColor = '#010711a3'
  c.shadowBlur = 92
  c.shadowOffsetY = 46
  c.fillStyle = '#0b182c'
  c.fill()
  c.shadowColor = 'transparent'
  c.strokeStyle = '#d8ecff60'
  c.lineWidth = 2
  c.stroke()
  // The exported screen is one shared image in both languages.
  label(['Active users · Utilisateurs actifs', 'New accounts · Nouveaux comptes',
    'Sessions by device · Sessions par appareil'][index], 213, 91, 34, '#e2ecff', 600)
  label('SAMPLE   /   EXEMPLE', 1050, 87, 28)
  line(
    [
      [145, 137],
      [1455, 137],
    ],
    '#263953',
  )
  if (index === 2) {
    let angle = -Math.PI / 2
    ;[56, 32, 12].forEach((n, i) => {
      const end = angle + (Math.PI * 2 * n) / 100
      c.beginPath()
      c.arc(490, 405, 163, angle, end - 0.035)
      c.lineWidth = 64
      c.strokeStyle = colors[i]
      c.stroke()
      angle = end
      label(['Desktop · PC', 'Mobile', 'Tablet · Tablette'][i], 805, 320 + 100 * i, 36, colors[i])
      label(n + '%', 1190, 320 + 100 * i, 42, 'white', 600)
    })
    label('100%', 406, 423, 54, 'white', 600)
  } else {
    const values = index ? [120, 210, 165, 290, 266, 340, 380] : [96, 175, 150, 276, 210, 350, 334]
    for (let i = 0; i < 5; i++)
      line(
        [
          [212, 190 + i * 95],
          [1388, 190 + i * 95],
        ],
        '#24354b',
      )
    const points = values.map((v, i) => [260 + i * 180, 570 - v])
    if (!index) {
      line(points, accent, 9)
      const fade = c.createLinearGradient(0, 196, 0, 570)
      fade.addColorStop(0, accent + '85')
      fade.addColorStop(1, accent + '00')
      c.lineTo(1340, 570)
      c.lineTo(260, 570)
      c.fillStyle = fade
      c.fill()
    }
    points.forEach(([x, y], i) => {
      if (index) {
        c.fillStyle = i === 6 ? accent : '#6c66b3'
        c.fillRect(x - 54, y, 108, 570 - y)
      } else {
        c.beginPath()
        c.arc(x, y, 14, 0, 2 * Math.PI)
        c.fillStyle = accent
        c.fill()
      }
      label(['Mon · Lun', 'Tue · Mar', 'Wed · Mer', 'Thu · Jeu', 'Fri · Ven', 'Sat · Sam', 'Sun · Dim'][i], x - 65, 632, 26)
    })
  }
  c.restore()
  const result = canvas.toDataURL('image/jpeg', 0.92)
  canvas.width = canvas.height = 0
  images.set(index, result)
  return result
}
