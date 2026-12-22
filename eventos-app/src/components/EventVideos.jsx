import { useEffect, useRef, useState } from 'react'

function youtube(url) {
  try {
    const u = new URL(url)
    if (u.protocol !== 'https:') return ''
    const host = u.hostname.replace(/^(www|m)\./, '')
    const [, path, id] = u.pathname.split('/')
    const value = host === 'youtu.be' ? path :
      ['youtube.com','youtube-nocookie.com'].includes(host) ?
        path === 'watch' ? u.searchParams.get('v') : ['shorts','live','embed'].includes(path) ? id : '' : ''
    return /^[\w-]{11}$/.test(value || '') ? value : ''
  } catch { return '' }
}

function validCover(url) {
  return !url || /^https:\/\/[^\s]+$/i.test(url) || /^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(url)
}

export function videoError(config) {
  for (const [index,v] of (config?.items || []).entries()) {
    const label = 'Video ' + (index+1) + ': '
    if (!v.title?.trim() || !youtube(v.url)) return label + 'completá el título y un enlace válido de YouTube.'
    if (!validCover(v.cover)) return label + 'usá una portada HTTPS.'
    if (v.duration && !/^\d+:[0-5]\d$/.test(v.duration)) return label + 'ingresá minutos y segundos, por ejemplo 5:15.'
  }
  return ''
}

export function VideoEditor({value, onChange}) {
  const items = value?.items || []
  const change = fields => onChange({...value,...fields})
  const error = videoError(value)
  const move = (i,delta) => {
    const copy = items.slice()
    copy.splice(i+delta,0,copy.splice(i,1)[0])
    change({items:copy})
  }
  const input = (obj,key,label,set,placeholder='') => <label className="block text-sm font-semibold">{label}
    <input className="form-input mt-1" value={obj?.[key] || ''} placeholder={placeholder} onChange={e=>set({[key]:e.target.value})}/>
  </label>
  return <section className="mt-6 border-t border-black/10 pt-5 space-y-4">
    <h3 className="font-bold text-[#285a47]">Videos relacionados</h3>
    <p className="text-sm">Aparecen al final de la ficha estándar. Si no agregás videos, la sección queda oculta.</p>
    {items.length>0 && <>
      {input(value,'heading','Título de la sección',change,'Videos relacionados')}
      {input(value,'intro','Introducción',change)}
      {input(value,'help','Ayuda para los subtítulos',change)}
    </>}
    {items.map((v,i)=>{
      const set = patch=>change({items:items.map((x,j)=>i===j?{...x,...patch}:x)})
      return <fieldset key={i} className="min-w-0 grid gap-3 p-4 border border-black/10 rounded-xl">
        <legend className="font-bold px-2">Video {i+1}</legend>
        {input(v,'title','Título *',set)}
        {input(v,'url','Enlace de YouTube *',set,'https://www.youtube.com/watch?v=…')}
        {input(v,'description','Descripción breve',set)}
        {input(v,'duration','Duración (minutos:segundos)',set,'5:15')}
        {v.cover?.startsWith('data:') ? <div><img className="rounded-lg w-36" src={v.cover} alt="Portada personalizada"/><button type="button" className="btn-ghost" onClick={()=>set({cover:''})}>Cambiar portada</button></div> :
          input(v,'cover','URL de portada personalizada',set,'Sin URL se usa la miniatura de YouTube')}
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn-ghost disabled:opacity-30" disabled={!i} onClick={()=>move(i,-1)}>↑ Subir</button>
          <button type="button" className="btn-ghost disabled:opacity-30" disabled={i===items.length-1} onClick={()=>move(i,1)}>↓ Bajar</button>
          <button type="button" className="btn-ghost" onClick={()=>change({items:items.filter((_,j)=>j!==i)})}>Quitar video</button>
        </div>
      </fieldset>
    })}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <button type="button" className="btn-ghost" onClick={()=>change({items:[...items,{title:'',url:''}]})}>+ Agregar video</button>
  </section>
}

function Player({video, close}) {
  const dialog = useRef(null)
  useEffect(()=>{dialog.current.showModal()},[])
  return <dialog ref={dialog} aria-label={video.title} className="m-auto w-[94vw] max-w-3xl rounded-2xl p-4 backdrop:bg-black/70" onClose={close}>
    <div className="flex items-center justify-between mb-3"><strong>{video.title}</strong>
      <button type="button" className="btn-ghost" onClick={()=>dialog.current.close()}>Cerrar ×</button></div>
    <iframe title={video.title} className="w-full aspect-video" allowFullScreen allow="autoplay; encrypted-media; picture-in-picture"
      referrerPolicy="strict-origin-when-cross-origin" src={'https://www.youtube-nocookie.com/embed/'+youtube(video.url)+'?autoplay=1&hl=es&cc_lang_pref=es&cc_load_policy=1'}/>
    <a className="block mt-3 underline text-sm" target="_blank" rel="noopener noreferrer" href={'https://www.youtube.com/watch?v='+youtube(video.url)}>Abrir en YouTube ↗</a>
  </dialog>
}

export default function EventVideos({value}) {
  const [index,setIndex] = useState(0)
  const [playing,setPlaying] = useState(null)
  const touch = useRef(null)
  const list = (value?.items || []).filter(v=>v?.title && youtube(v.url))
  const n = list.length
  if (!n) return null
  const step = d=>setIndex(i=>(i+d+n)%n)
  return <section className="mt-12 text-[#285a47]" aria-label="Videos relacionados">
    <div className="flex flex-wrap gap-3 items-center justify-between mb-5">
      <div><h2 className="font-bold text-2xl">{value.heading || 'Videos relacionados'}</h2>
        {value.intro && <p className="text-sm mt-1 text-[#4f4c4d]">{value.intro}</p>}</div>
      {n>1 && <div className={'flex items-center gap-2 '+(n<3?'md:hidden':'')}>
        <span className="md:hidden text-sm" aria-live="polite">{index+1} de {n}</span>
        {[-1,1].map(d=><button type="button" key={d} className="rounded-full bg-white size-11 border border-black/10 hover:bg-[#a8d5c1]" aria-label={d<0?'Video anterior':'Video siguiente'} onClick={()=>step(d)}>{d<0?'←':'→'}</button>)}
      </div>}
    </div>
    <div className="grid gap-4 md:grid-cols-3 touch-pan-y" onTouchStart={e=>{touch.current=e.touches[0]}} onTouchEnd={e=>{
      const start=touch.current, end=e.changedTouches[0]
      if (!start || !end) return
      const dx=end.clientX-start.clientX
      if(Math.abs(dx)>50 && Math.abs(dx)>Math.abs(end.clientY-start.clientY)) step(dx<0?1:-1)
      touch.current=null
    }}>
      {Array.from({length:Math.min(n,3)},(_,i)=>{
        const v=list[(index+i)%n]
        return <button type="button" key={(index+i)%n} aria-label={'Reproducir '+v.title} onClick={()=>setPlaying(v)}
          className={(i?'hidden md:flex':'flex')+' flex-col text-left bg-white rounded-2xl overflow-hidden shadow-sm hover:shadow-md'}>
          <span className="relative block w-full aspect-video bg-sky-100 overflow-hidden">
            <img loading="lazy" alt="" className="size-full object-cover" src={validCover(v.cover)&&v.cover?v.cover:'https://i.ytimg.com/vi/'+youtube(v.url)+'/hqdefault.jpg'}/>
            {v.duration && <span className="absolute bottom-2 right-2 rounded bg-black/80 text-white text-xs px-2 py-1">{v.duration}</span>}
          </span>
          <span className="p-4 flex flex-col flex-1 gap-2">
            <strong className="text-lg">{v.title}</strong>
            <span className="text-sm text-[#4f4c4d]">{v.description}</span>
            <span className="mt-auto pt-2 text-[#a73a00] font-bold text-sm">▶ Ver video</span>
          </span>
        </button>
      })}
    </div>
    {value.help && <details className="mt-5 text-sm"><summary className="cursor-pointer font-semibold">¿Cómo activo los subtítulos en español?</summary><p className="mt-2">{value.help}</p></details>}
    {playing && <Player video={playing} close={()=>setPlaying(null)}/>}
  </section>
}
