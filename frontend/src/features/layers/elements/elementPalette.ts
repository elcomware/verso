// IDs and paints only. Keep heavy drawing geometry out of the editor’s swatch controls.
export const moonIds = {
  'moon':232,
  'teacher':233,
  'girl':234,
  'tech':235,
  'projector':236,
  'class':237,
  'school':238,
  'desk':239,
  'teacher-worry':240,
  'sketch':241,
  'plane':242,
  'lamp':243,
  'cable':244,
} as const

export const contour='#142F3A'
export type ElementPalette=Record<string,string>
export const pigments:Readonly<Partial<Record<number,readonly string[]>>>={
  [moonIds['moon']]:['#E58A2A','#F6A436','#FFF1B1','#FFDE85','#FFBE49','#148977','#FFFCF3','#FA6B4E'],
  [moonIds['teacher']]:['#FFFCF3','#FFDF87','#AD5F3C','#FFBE49','#7F3929','#EB853D','#345463','#D88351','#FA6B4E','#BB5140','#148977'],
  [moonIds['girl']]:['#FFBE49','#FFFCF3','#64291D','#345463','#92462F','#FA6B4E','#A2DED0','#C56B42','#BB5140','#148977','#D44E38','#C23C32','#FFB57D','#EB853D'],
  [moonIds['tech']]:['#FFFCF3','#345463','#148977','#A2DED0','#AD5F3C','#7F3929','#D88351','#FA6B4E','#FFBE49','#0D6E62'],
  [moonIds['projector']]:['#A2DED0','#DBF2E9','#FFFCF3','#148977','#0C635D','#FFFFFF','#FA6B4E','#4058B5','#292F62','#FFDE85','#426672','#FFBE49'],
  [moonIds['class']]:['#FFBE49','#FFFCF3','#345463','#A2DED0','#C57749','#92462F','#915036','#FA6B4E','#4058B5','#148977','#E79E6B','#64291D','#253F95','#D35B3E','#FCA56F','#8B4127','#09685C','#DA8E59','#93472E','#DA8053','#DC6A4B','#C56B42','#BD3B35'],
  [moonIds['school']]:['#148977','#A2DED0','#FFFCF3','#FFBE49','#FFDE85','#FA6B4E','#DBF2E9','#FFF1C0','#E88C25','#C14637','#FFC38E'],
  [moonIds['desk']]:['#FFFCF3','#FFBE49','#E88C25','#148977','#FFF1C0','#A2DED0','#4058B5','#FA6B4E','#FFDE85','#DBF2E9'],
  [moonIds['teacher-worry']]:['#FFFCF3','#FFDF87','#7F3929','#FFBE49','#AD5F3C','#EB853D','#345463','#FA6B4E','#BB5140','#D88351','#148977'],
  [moonIds['sketch']]:['#148977','#D8EFE7','#FFBE49','#A2DED0','#FA6B4E','#FFDF87','#FFFCF3','#EB853D','#A0D3CC','#63BEB1'],
  [moonIds['plane']]:['#A2DED0','#148977','#FFFCF3','#DBF2E9','#FFBE49','#FA6B4E','#FFDE85'],
  [moonIds['lamp']]:['#FFBE49','#148977','#FFFCF3','#A2DED0','#FA6B4E','#FFF1C0','#E88C25','#BDC9FA','#DBF2E9','#4058B5','#FFDE85','#FFFFFF'],
  [moonIds['cable']]:['#2B505F','#FFFCF3','#DBF2E9','#FFBE49','#FA6B4E','#148977','#496B78','#A2DED0','#E88C25'],
}

// Static art and hand-drawn frames use the same compiled outline.
const shapes = new WeakMap<{d:string},Path2D>()
export function compiledPath(part:{d:string}) {
  let shape=shapes.get(part)
  if (!shape) {
    shape=new Path2D(part.d)
    shapes.set(part,shape)
  }
  return shape
}

export function pigment(original:string,ink:string,changed?:ElementPalette) {
  return original===contour?ink:changed?.[original]??original
}

// A project records only changed paints. Reverting the last edit drops the map.
export function recolour(palette:ElementPalette|undefined,source:string,hex?:string):ElementPalette|undefined {
  const copy={...palette}
  if(!hex||hex.toUpperCase()===source)delete copy[source]
  else copy[source]=hex
  return Object.keys(copy).length?copy:undefined
}
