import React,{useEffect,useRef,useState} from 'react'
import { X } from 'lucide-react'
export default function Modal({open,title,subtitle,onClose,children,footer,size='md'}){
 const [dirty,setDirty]=useState(false),root=useRef(null)
 useEffect(()=>{setDirty(false)},[open,title])
 if(!open)return null
 const close=()=>{if(!dirty||window.confirm('Descartar as alterações ainda não salvas?'))onClose()}
 const capture=e=>{const button=e.target.closest('button');if(dirty&&button&&button.textContent.trim()==='Cancelar'&&!window.confirm('Descartar as alterações ainda não salvas?')){e.preventDefault();e.stopPropagation()}}
 return <><div className="modal-backdrop" onMouseDown={close}/><section ref={root} data-unsaved={dirty?'true':undefined} onChangeCapture={()=>setDirty(true)} className={`modal modal-${size}`} role="dialog" aria-modal="true" aria-label={title}><header className="modal-head"><div><h2>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div><button className="icon-button" onClick={close} aria-label="Fechar"><X/></button></header><div className="modal-body">{children}</div>{footer&&<footer className="modal-foot" onClickCapture={capture}>{footer}</footer>}</section></>
}
