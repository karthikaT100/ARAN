import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Activity, AlertTriangle, BarChart3, Bot, ChevronRight, CircleCheck,
  FileSearch, FileUp, LayoutDashboard, Menu, Search, Shield, ShieldAlert,
  Siren, Upload, X, Zap,
} from 'lucide-react'
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'

type Page = 'Dashboard' | 'Incidents' | 'ARAN Assistant' | 'Response' | 'Analytics'
type EventRow = { id:string; timestamp:string; category:string; severity:string; source_ip:string; user_name:string; device:string; location:string; description:string; risk_score:number }

const fallbackEvents: EventRow[] = [
  {id:'EVT-9841',timestamp:'2 min ago',category:'Authentication',severity:'Critical',source_ip:'185.220.101.42',user_name:'maya.k',device:'Unknown Linux',location:'Moscow, RU',description:'Multiple failed login attempts followed by a successful login',risk_score:96},
  {id:'EVT-9838',timestamp:'5 min ago',category:'Endpoint',severity:'High',source_ip:'10.24.4.18',user_name:'liam.s',device:'WIN-DELL-482',location:'Seattle, US',description:'Unsigned executable from a temporary directory',risk_score:78},
  {id:'EVT-9835',timestamp:'9 min ago',category:'Data Access',severity:'Medium',source_ip:'10.24.8.31',user_name:'sarah.p',device:'MacBook-Pro',location:'Austin, US',description:'Unusual data export outside business hours',risk_score:62},
  {id:'EVT-9831',timestamp:'14 min ago',category:'Network',severity:'Low',source_ip:'10.24.2.9',user_name:'system',device:'Gateway-01',location:'Internal',description:'Port scan signature detected and blocked',risk_score:34},
]

const nav = [
  {name:'Dashboard' as Page, icon:LayoutDashboard},
  {name:'Incidents' as Page, icon:ShieldAlert},
  {name:'ARAN Assistant' as Page, icon:Bot},
  {name:'Response' as Page, icon:Siren},
  {name:'Analytics' as Page, icon:BarChart3},
]

function SeverityBadge({severity}:{severity:string}) {
  return <span className={`badge badge-${severity.toLowerCase()}`}>{severity}</span>
}

function MetricCard({title,value,icon:Icon,color,detail}:{title:string;value:string|number;icon:any;color:string;detail:string}) {
  return (
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} className="glass metric-card">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-[11px] uppercase tracking-[.16em] text-slate-500 font-bold">{title}</div>
          <div className="mt-3 text-3xl font-semibold text-slate-100">{value}</div>
        </div>
        <div className="rounded-lg p-2" style={{background:`${color}12`,color}}><Icon size={18}/></div>
      </div>
      <div className="mt-3 text-xs text-slate-500">{detail}</div>
    </motion.div>
  )
}

export default function App() {
  const [page,setPage] = useState<Page>('Dashboard')
  const [sidebar,setSidebar] = useState(false)
  const [events,setEvents] = useState<EventRow[]>(fallbackEvents)
  const [filter,setFilter] = useState('All')
  const [search,setSearch] = useState('')
  const [selectedIncident,setSelectedIncident] = useState<string|null>(null)
  const [detail,setDetail] = useState<any>(null)
  const [chat,setChat] = useState('')
  const [investigation,setInvestigation] = useState<any>(null)
  const [assistantRunning,setAssistantRunning] = useState(false)
  const [uploadResult,setUploadResult] = useState<any>(null)
  const [actions,setActions] = useState<any[]>([])
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    fetch('/api/dashboard').then(r=>r.ok?r.json():Promise.reject()).then(d=>{
      if (d.events?.length) setEvents(d.events)
      setActions(d.response_actions || [])
    }).catch(()=>{})
  },[])

  useEffect(() => {
    if (selectedIncident) fetch(`/api/incidents/${selectedIncident}`).then(r=>r.json()).then(setDetail).catch(()=>setDetail(null))
  },[selectedIncident])

  const filteredEvents = useMemo(() => events.filter(e =>
    (filter==='All'||e.severity===filter) &&
    `${e.id} ${e.category} ${e.user_name} ${e.source_ip} ${e.location}`.toLowerCase().includes(search.toLowerCase())
  ),[events,filter,search])

  async function runInvestigation(query?:string) {
    setAssistantRunning(true)
    try {
      const r=await fetch('/api/investigate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query:query||chat||'Investigate suspicious login activity'})})
      if(!r.ok) throw new Error('Investigation service unavailable')
      setInvestigation(await r.json())
    } catch {
      setInvestigation({
        incident_id:'INC-2026-001',risk_score:96,severity:'Critical',mode:'demo',
        summary:'The demo correlated 8 failed attempts, a successful login from an unusual location and a previously unseen device.',
        findings:['8 failed authentication attempts in 12 minutes','Successful login from 185.220.101.42','New Linux device and Moscow location'],
        recommended_actions:['Request password reset','Recommend MFA activation','Escalate to administrator'],
        activities:[{agent:'Orchestrator',action:'Selected authentication investigation workflow',status:'complete'}, {agent:'Detection',action:'Correlated authentication events',status:'complete'}, {agent:'Risk Assessment',action:'Calculated risk score 96/100',status:'complete'}, {agent:'Response',action:'Prepared approval-required recommendations',status:'awaiting approval'}]
      })
    } finally { setAssistantRunning(false); setChat('') }
  }

  async function uploadFile(file:File) {
    setUploadResult(null)
    const form=new FormData(); form.append('file',file)
    try {
      const r=await fetch('/api/events/upload',{method:'POST',body:form})
      if(!r.ok) throw new Error('The file could not be validated')
      setUploadResult(await r.json())
    } catch(e:any) { setUploadResult({error:e.message}) }
  }

  async function decideAction(action:string,decision:'approved'|'rejected') {
    const r=await fetch('/api/response-actions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({incident_id:'INC-2026-001',action,decision})})
    if(r.ok) {
      const record=await r.json()
      setActions(a=>[{id:record.id,action,status:record.status,created_at:new Date().toISOString()},...a])
    }
  }

  function navigate(name:Page) { setPage(name); setSidebar(false); setSelectedIncident(null) }

  const trend=[{time:'00:00',threats:12},{time:'04:00',threats:18},{time:'08:00',threats:31},{time:'12:00',threats:27},{time:'16:00',threats:44},{time:'20:00',threats:39},{time:'Now',threats:52}]
  const pie=[{name:'Critical',value:21,color:'#f05f73'},{name:'High',value:34,color:'#f7a94b'},{name:'Medium',value:27,color:'#42b8d3'},{name:'Low',value:18,color:'#50c6a7'}]

  function Header() {
    return <header className="topbar">
      <div className="flex items-center gap-3">
        <button className="mobile-menu soft-btn" onClick={()=>setSidebar(v=>!v)}><Menu size={18}/></button>
        <div><div className="text-sm font-semibold text-slate-200">{page}</div><div className="text-[11px] text-slate-600">SOC Operations / Enterprise Network</div></div>
      </div>
      <div className="flex items-center gap-3">
        <button className="soft-btn hide-mobile flex items-center gap-2" onClick={()=>fileRef.current?.click()}><Upload size={15}/> Import logs</button>
        <input ref={fileRef} type="file" accept=".csv,.json" className="hidden" onChange={e=>e.target.files?.[0]&&uploadFile(e.target.files[0])}/>
        <button className="soft-btn relative" aria-label="Notifications"><AlertTriangle size={16}/><span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-red-400"/></button>
        <div className="flex items-center gap-2 border-l border-slate-800 pl-3">
          <div className="h-8 w-8 rounded-full bg-cyan-900/60 grid place-items-center text-cyan-300 text-xs font-bold">AK</div>
          <div className="hide-mobile"><div className="text-xs text-slate-300">A. Kumar</div><div className="text-[10px] text-slate-600">SOC Administrator</div></div>
        </div>
      </div>
    </header>
  }

  function Sidebar() {
    return <aside className={`sidebar ${sidebar?'open':''}`}>
      <div className="h-[72px] px-5 flex items-center gap-3 border-b border-slate-800/70">
        <div className="h-9 w-9 rounded-lg border border-cyan-400/30 bg-cyan-400/10 grid place-items-center"><Shield className="text-cyan-300" size={21}/></div>
        <div><div className="text-[15px] font-black tracking-[.12em] text-slate-100">ARAN</div><div className="text-[8px] tracking-[.18em] text-cyan-500">CYBER DEFENCE</div></div>
      </div>
      <nav className="p-4 space-y-1">
        {nav.map(item=><button key={item.name} className={`nav-item ${page===item.name?'active':''}`} onClick={()=>navigate(item.name)}><item.icon size={17}/><span className="text-[13px] font-semibold">{item.name}</span></button>)}
      </nav>
      <div className="absolute bottom-5 left-4 right-4 glass p-3">
        <div className="flex items-center gap-2"><div className="pulse"/><span className="text-xs text-slate-300">Defence systems active</span></div>
        <div className="mt-2 text-[10px] text-slate-600">ARAN Core • 99.98% uptime</div>
      </div>
    </aside>
  }

  function Dashboard() {
    return <>
      <div className="mb-5 flex items-end justify-between">
        <div><h1 className="text-xl font-semibold text-slate-100">Security overview</h1><p className="mt-1 text-xs text-slate-500">Real-time posture across monitored assets</p></div>
        <div className="flex items-center gap-2 text-[11px] text-slate-500"><span className="pulse"/> Last synchronized 30 seconds ago</div>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        <MetricCard title="Total events" value="1,248" icon={Activity} color="#55d7ef" detail="+12.4% today"/>
        <MetricCard title="Critical threats" value="24" icon={Siren} color="#f05f73" detail="3 require immediate review"/>
        <MetricCard title="High risk" value="37" icon={ShieldAlert} color="#f7a94b" detail="+5 since last hour"/>
        <MetricCard title="Medium risk" value="52" icon={AlertTriangle} color="#42b8d3" detail="Stable"/>
        <MetricCard title="Resolved" value="128" icon={CircleCheck} color="#50c6a7" detail="94% success rate"/>
        <MetricCard title="Investigations" value="9" icon={FileSearch} color="#8b96ef" detail="4 agent-assisted"/>
      </div>
      <div className="mt-4 grid xl:grid-cols-[1.55fr_1fr] gap-4">
        <section className="glass p-4">
          <div className="flex items-center justify-between mb-3"><div><h2 className="text-sm font-semibold">Threat activity</h2><p className="text-[11px] text-slate-600">Detection volume • 24 hours</p></div><select className="soft-btn text-xs"><option>24 hours</option><option>7 days</option></select></div>
          <div className="h-56"><ResponsiveContainer width="100%" height="100%"><AreaChart data={trend}><defs><linearGradient id="cyan" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#55d7ef" stopOpacity={.28}/><stop offset="95%" stopColor="#55d7ef" stopOpacity={0}/></linearGradient></defs><CartesianGrid stroke="#1b2a3d" strokeDasharray="3 3"/><XAxis dataKey="time" tick={{fill:'#65778a',fontSize:10}}/><YAxis tick={{fill:'#65778a',fontSize:10}}/><Tooltip contentStyle={{background:'#0b1628',border:'1px solid #1d3850',borderRadius:8}}/><Area type="monotone" dataKey="threats" stroke="#55d7ef" fill="url(#cyan)" strokeWidth={2}/></AreaChart></ResponsiveContainer></div>
        </section>
        <section className="glass p-4">
          <div className="mb-1"><h2 className="text-sm font-semibold">Risk distribution</h2><p className="text-[11px] text-slate-600">Current open threats</p></div>
          <div className="h-56 flex items-center"><ResponsiveContainer width="55%" height="100%"><PieChart><Pie data={pie} innerRadius={48} outerRadius={70} dataKey="value" stroke="none">{pie.map(p=><Cell key={p.name} fill={p.color}/>)}</Pie><Tooltip contentStyle={{background:'#0b1628',border:'1px solid #1d3850',borderRadius:8}}/></PieChart></ResponsiveContainer><div className="space-y-3">{pie.map(p=><div key={p.name} className="flex items-center justify-between gap-7 text-xs"><span className="text-slate-400 flex items-center gap-2"><i className="h-2 w-2 rounded-full" style={{background:p.color}}/>{p.name}</span><b>{p.value}%</b></div>)}</div></div>
        </section>
      </div>
      <section className="glass mt-4 overflow-hidden">
        <div className="p-4 flex flex-wrap gap-3 items-center justify-between">
          <div><h2 className="text-sm font-semibold">Recent security events</h2><p className="text-[11px] text-slate-600">Live simulated telemetry</p></div>
          <div className="flex items-center gap-2">
            <div className="relative"><Search size={14} className="absolute left-3 top-2.5 text-slate-600"/><input className="input !py-1.5 !pl-8 !w-44 text-xs" placeholder="Search events" value={search} onChange={e=>setSearch(e.target.value)}/></div>
            {['All','Critical','High','Medium','Low'].map(f=><button key={f} onClick={()=>setFilter(f)} className={`soft-btn text-[11px] ${filter===f?'!text-cyan-300 !border-cyan-500/30':''}`}>{f}</button>)}
          </div>
        </div>
        {filteredEvents.length?filteredEvents.map(e=><button key={e.id} onClick={()=>navigate('Incidents')} className="table-row w-full text-left hover:bg-cyan-400/[.025] transition">
          <div><div className="text-xs text-cyan-300 font-mono">{e.id}</div><div className="text-[10px] text-slate-600">{e.timestamp}</div></div><div><SeverityBadge severity={e.severity}/><div className="mt-1 text-xs text-slate-300">{e.category}</div></div><div className="hide-small"><div className="text-xs text-slate-300">{e.user_name}</div><div className="text-[10px] text-slate-600">{e.source_ip}</div></div><div className="hide-small text-xs text-slate-400">{e.location}</div><ChevronRight className="justify-self-end text-slate-700" size={15}/>
        </button>):<div className="p-10 text-center text-sm text-slate-500">No events match this filter.</div>}
      </section>
    </>
  }

  function Incidents() {
    if(selectedIncident) {
      return detail?<section>
        <button className="soft-btn mb-4 text-xs" onClick={()=>setSelectedIncident(null)}>← All incidents</button>
        <div className="grid lg:grid-cols-[1fr_340px] gap-4">
          <div className="glass p-5"><div className="flex items-start justify-between"><div><SeverityBadge severity={detail.incident.severity}/><h1 className="mt-3 text-xl font-semibold">{detail.incident.title}</h1><div className="text-xs text-slate-500 mt-1">{detail.incident.id} • Detected 18 minutes ago</div></div><div className="text-center"><div className="text-3xl font-bold text-red-400">{detail.incident.risk_score}</div><div className="text-[10px] text-slate-600">RISK SCORE</div></div></div>
            <h3 className="mt-8 mb-3 text-xs uppercase tracking-wider text-slate-500">AI-generated findings</h3><div className="space-y-2">{detail.investigation?.findings?JSON.parse(detail.investigation.findings).map((f:string)=><div key={f} className="rounded-lg border border-slate-700/50 bg-slate-900/30 p-3 text-xs text-slate-300 flex gap-2"><Zap size={14} className="text-cyan-400 shrink-0"/>{f}</div>):<div className="text-xs text-slate-500">No findings available.</div>}</div>
            <h3 className="mt-8 mb-3 text-xs uppercase tracking-wider text-slate-500">Related security events</h3>{detail.events.map((e:any)=><div key={e.id} className="table-row !grid-cols-[1fr_1fr_1fr] !px-0"><span className="text-xs text-cyan-300">{e.id}</span><span className="text-xs">{e.description}</span><SeverityBadge severity={e.severity}/></div>)}
          </div>
          <aside className="space-y-4"><div className="glass p-4"><h3 className="text-sm font-semibold">Evidence collection</h3>{detail.events.map((e:any)=><div key={e.id} className="mt-3 border-l border-cyan-500/40 pl-3"><div className="text-xs text-slate-300">{e.category}</div><div className="text-[10px] text-slate-600">{e.source_ip} • {e.location}</div></div>)}</div>
            <div className="glass p-4"><h3 className="text-sm font-semibold">Recommended response</h3><div className="mt-3 text-xs text-slate-400">Human approval is required for account or session changes.</div><button onClick={()=>navigate('Response')} className="primary-btn mt-4 w-full text-xs">Review response actions</button></div>
          </aside>
        </div>
      </section>:<div className="glass p-10 text-center text-slate-500">Loading investigation…</div>
    }
    return <section className="glass overflow-hidden"><div className="p-4 flex justify-between"><div><h1 className="text-lg font-semibold">Incidents</h1><p className="text-xs text-slate-500">Investigation workspace</p></div><button className="primary-btn text-xs flex gap-2 items-center" onClick={()=>runInvestigation().then(()=>navigate('ARAN Assistant'))}><Bot size={15}/> Create investigation</button></div>
      {[{id:'INC-2026-001',title:'Suspicious login activity',category:'Authentication',severity:'Critical',risk_score:96,status:'Investigating',created_at:'18 min ago'}, {id:'INC-2026-002',title:'Unsigned process execution',category:'Endpoint',severity:'High',risk_score:78,status:'Open',created_at:'42 min ago'}].map(i=><button onClick={()=>setSelectedIncident(i.id)} key={i.id} className="table-row w-full text-left hover:bg-cyan-400/[.025]"><div><div className="text-xs text-cyan-300 font-mono">{i.id}</div><div className="text-[10px] text-slate-600">{i.created_at}</div></div><div><div className="text-xs text-slate-200">{i.title}</div><div className="text-[10px] text-slate-600">{i.category}</div></div><SeverityBadge severity={i.severity}/><div className="text-sm text-slate-300">{i.risk_score}/100</div><div className="flex justify-end"><span className="text-[10px] text-amber-400">{i.status}</span></div></button>)}
    </section>
  }

  function Assistant() {
    return <div className="grid xl:grid-cols-[1fr_340px] gap-4">
      <section className="glass min-h-[600px] flex flex-col">
        <div className="p-4 border-b border-slate-800/70 flex items-center gap-3"><div className="h-9 w-9 rounded-lg bg-cyan-400/10 border border-cyan-400/20 grid place-items-center"><Bot size={18} className="text-cyan-300"/></div><div><h1 className="text-sm font-semibold">ARAN Agentic Assistant</h1><p className="text-[10px] text-cyan-500">Multi-agent investigation mode</p></div></div>
        <div className="p-5 flex-1 space-y-4">
          <div className="max-w-xl rounded-xl rounded-tl-sm border border-slate-700/50 bg-slate-900/40 p-4 text-sm text-slate-300">Investigate suspicious login activity for account maya.k.</div>
          {investigation&&<div className="max-w-2xl rounded-xl rounded-tr-sm border border-cyan-500/15 bg-cyan-400/[.035] p-4">
            <div className="flex items-center gap-2 text-cyan-300 text-sm font-semibold"><CircleCheck size={16}/> Investigation complete</div><p className="mt-3 text-sm leading-6 text-slate-300">{investigation.summary}</p>
            <div className="mt-4 grid sm:grid-cols-2 gap-2">{investigation.findings.map((f:string)=><div key={f} className="rounded-lg bg-slate-950/40 p-3 text-xs text-slate-400">{f}</div>)}</div>
          </div>}
        </div>
        <div className="p-4 border-t border-slate-800/70"><div className="flex gap-2"><input className="input" value={chat} onChange={e=>setChat(e.target.value)} onKeyDown={e=>e.key==='Enter'&&runInvestigation()} placeholder="Ask ARAN to investigate, correlate or assess risk…"/><button className="primary-btn" disabled={assistantRunning} onClick={()=>runInvestigation()}>{assistantRunning?'Running…':'Run'}</button></div></div>
      </section>
      <aside className="glass p-4"><h2 className="text-sm font-semibold">Agent activity</h2><p className="mt-1 text-[10px] text-slate-600">Orchestrated workflow</p>
        <div className="mt-3">{(investigation?.activities||[{agent:'Orchestrator',action:'Ready to interpret a security request',status:'idle'}]).map((a:any,i:number)=><motion.div initial={{opacity:0,x:8}} animate={{opacity:1,x:0}} transition={{delay:i*.08}} key={i} className="agent-step"><div className="h-8 w-8 rounded-full bg-cyan-400/10 border border-cyan-400/20 grid place-items-center"><Bot size={14} className="text-cyan-300"/></div><div><div className="text-xs font-semibold text-slate-300">{a.agent}</div><div className="mt-1 text-[10px] leading-4 text-slate-600">{a.action}</div></div><span className={`text-[9px] ${a.status==='complete'?'text-cyan-500':'text-amber-500'}`}>{a.status}</span></motion.div>)}</div>
        {investigation&&<button className="primary-btn w-full mt-4 text-xs flex justify-center gap-2" onClick={()=>navigate('Response')}><Shield size={14}/> Review recommended actions</button>}
      </aside>
    </div>
  }

  function ResponsePage() {
    const responseActions=['Request password reset','Recommend MFA activation','Revoke suspicious session','Temporarily restrict account','Escalate to administrator']
    return <section className="grid xl:grid-cols-[1fr_380px] gap-4"><div className="glass p-5"><div className="flex justify-between"><div><h1 className="text-lg font-semibold">Response management</h1><p className="text-xs text-slate-500">Approval-required defensive actions</p></div><SeverityBadge severity="Critical"/></div>
      <div className="mt-5"><div className="text-xs text-slate-500">INC-2026-001 • Suspicious login activity</div><div className="mt-1 text-sm text-slate-200">maya.k • Risk score 96/100</div></div>
      <div className="mt-5 space-y-2">{responseActions.map((action,i)=><div key={action} className="rounded-lg border border-slate-700/50 bg-slate-950/20 p-3 flex items-center justify-between gap-3"><div className="flex items-center gap-3"><div className="h-8 w-8 rounded-lg bg-cyan-400/[.07] grid place-items-center"><Shield size={15} className="text-cyan-400"/></div><div><div className="text-xs text-slate-300">{action}</div><div className="text-[10px] text-slate-600">{i<2?'Account protection':'Simulated environment action'}</div></div></div><div className="flex gap-2"><button className="soft-btn text-xs" onClick={()=>decideAction(action,'rejected')}>Reject</button><button className="primary-btn text-xs" onClick={()=>decideAction(action,'approved')}>Approve</button></div></div>)}</div>
      </div><aside className="glass p-4"><h2 className="text-sm font-semibold">Response history</h2>{actions.length?actions.map((a,i)=><div key={i} className="mt-3 border-b border-slate-800 pb-3"><div className="text-xs text-slate-300">{a.action||'Password reset simulation'}</div><div className="mt-1 text-[10px] text-cyan-500">{a.status}</div></div>):<div className="mt-4 rounded-lg border border-dashed border-slate-700 p-5 text-center text-xs text-slate-600">No response actions recorded</div>}</aside></section>
  }

  function Analytics() {
    const category=[{name:'Auth',value:38},{name:'Endpoint',value:27},{name:'Network',value:19},{name:'Data',value:11},{name:'Malware',value:5}]
    return <div className="grid lg:grid-cols-2 gap-4"><section className="glass p-4"><h2 className="text-sm font-semibold">Threat trends</h2><div className="h-64 mt-4"><ResponsiveContainer><AreaChart data={trend}><CartesianGrid stroke="#1b2a3d" strokeDasharray="3 3"/><XAxis dataKey="time" tick={{fill:'#65778a',fontSize:10}}/><YAxis tick={{fill:'#65778a',fontSize:10}}/><Tooltip/><Area dataKey="threats" stroke="#55d7ef" fill="#55d7ef" fillOpacity={.12}/></AreaChart></ResponsiveContainer></div></section><section className="glass p-4"><h2 className="text-sm font-semibold">Incident categories</h2><div className="h-64 mt-4"><ResponsiveContainer><BarChart data={category}><CartesianGrid stroke="#1b2a3d" strokeDasharray="3 3"/><XAxis dataKey="name" tick={{fill:'#65778a',fontSize:10}}/><YAxis tick={{fill:'#65778a',fontSize:10}}/><Tooltip/><Bar dataKey="value" fill="#39bad3" radius={[5,5,0,0]}/></BarChart></ResponsiveContainer></div></section>
      <section className="glass p-4"><h2 className="text-sm font-semibold">Investigation status</h2><div className="mt-5 grid grid-cols-2 gap-3">{[['Open',9,'#f7a94b'],['In progress',4,'#55d7ef'],['Resolved',128,'#50c6a7'],['Escalated',3,'#f05f73']].map(([l,v,c])=>{const [label,value,color]=[l,v,c] as [string,number,string];return <div key={label} className="rounded-lg bg-slate-950/30 p-4"><div className="text-2xl font-semibold" style={{color}}>{value}</div><div className="mt-1 text-xs text-slate-500">{label}</div></div>})}</div></section>
      <section className="glass p-4"><h2 className="text-sm font-semibold">Detection statistics</h2><div className="mt-5 space-y-4">{[['Detections',1248,100],['Correlated events',386,31],['Confirmed incidents',43,8],['False positives',28,5]].map(([l,v,p])=><div key={l as string}><div className="flex justify-between text-xs"><span className="text-slate-400">{l}</span><b>{v}</b></div><div className="mt-2 h-1.5 rounded-full bg-slate-800"><div className="h-full rounded-full bg-cyan-500" style={{width:`${p}%`}}/></div></div>)}</div></section></div>
  }

  return <div className="app-shell"><Sidebar/><main className="main"><Header/><div className="content">{page==='Dashboard'?<Dashboard/>:page==='Incidents'?<Incidents/>:page==='ARAN Assistant'?<Assistant/>:page==='Response'?<ResponsePage/>:<Analytics/>}</div></main>
    {uploadResult&&<div className="fixed bottom-5 right-5 z-50 glass w-[340px] p-4"><button className="absolute right-3 top-3 text-slate-500" onClick={()=>setUploadResult(null)}><X size={15}/></button><div className="flex gap-3"><FileUp className="text-cyan-400"/><div><div className="text-sm font-semibold">{uploadResult.error?'Upload failed':'Log import complete'}</div><div className="mt-1 text-xs text-slate-500">{uploadResult.error||`${uploadResult.accepted} records accepted • ${uploadResult.failed_login_attempts} failed logins • ${uploadResult.suspicious_ip_count} suspicious IP indicators`}</div></div></div></div>}
  </div>
}
