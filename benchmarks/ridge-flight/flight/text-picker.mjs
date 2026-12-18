// Keep the existing select values and change handlers; replace only the native
// popup (whose background and selection fill are owned by the browser/OS).
export function textPickers(dialog){
  let active=null
  const refreshers=[]
  for(const select of dialog.querySelectorAll('.sky-setting select')){
    const row=select.parentElement,label=row.firstElementChild
    const button=document.createElement('button'),choices=document.createElement('div')
    const value=document.createElement('span')
    label.id=select.id+'-label'
    value.id=select.id+'-value'
    button.type='button';button.className='text-picker'
    button.setAttribute('aria-labelledby',label.id+' '+value.id)
    button.setAttribute('aria-expanded','false')
    if(select.hasAttribute('aria-describedby'))
      button.setAttribute('aria-describedby',select.getAttribute('aria-describedby'))
    choices.id=select.id+'-choices';choices.className='text-picker-options';choices.hidden=true
    choices.setAttribute('role','group');choices.setAttribute('aria-labelledby',label.id)
    button.setAttribute('aria-controls',choices.id)
    const chevron=document.createElement('span')
    chevron.className='text-picker-chevron';chevron.setAttribute('aria-hidden','true');chevron.textContent='⌄'
    button.append(value,chevron)
    select.hidden=true
    row.insertBefore(button,select);row.insertBefore(choices,select)

    const available=()=>[...select.options].filter(option=>!option.hidden)
    const enabled=()=>[...choices.querySelectorAll('button:not(:disabled)')]
    const close=(restore=false)=>{
      if(active!==close)return
      active=null;choices.hidden=true;button.setAttribute('aria-expanded','false')
      if(restore)button.focus({preventScroll:true})
    }
    const refresh=()=>{
      value.textContent=select.selectedOptions[0]?.textContent??''
      button.disabled=select.disabled
      if(active===close&&(select.disabled||row.hidden))close()
    }
    refreshers.push(refresh)
    function open(position){
      active?.()
      choices.replaceChildren(...available().map(option=>{
        const item=document.createElement('button')
        item.type='button';item.textContent=option.textContent;item.disabled=option.disabled
        item.setAttribute('aria-pressed',String(option.selected))
        item.onclick=()=>{
          const changed=select.value!==option.value
          select.value=option.value
          close(true)
          if(changed){
            select.dispatchEvent(new Event('input',{bubbles:true}))
            select.dispatchEvent(new Event('change',{bubbles:true}))
          }
        }
        return item
      }))
      active=close;choices.hidden=false;button.setAttribute('aria-expanded','true')
      const items=enabled()
      const target=position==='first'?items[0]:position==='last'?items.at(-1):
        items.find(item=>item.getAttribute('aria-pressed')==='true')??items[0]
      if(target)target.focus()
    }
    button.onclick=()=>active===close?close():open()
    row.addEventListener('focusout',event=>{
      if(!row.contains(event.relatedTarget))close()
    })
    row.addEventListener('keydown',event=>{
      const key=event.key,opened=active===close
      if(key==='Escape'&&opened){event.preventDefault();event.stopPropagation();close(true);return}
      if(!['ArrowDown','ArrowUp','Home','End'].includes(key)||event.altKey||event.ctrlKey||event.metaKey)return
      event.preventDefault();event.stopPropagation()
      if(!opened){open(key==='Home'?'first':key==='End'?'last':undefined);return}
      const items=enabled(),i=items.indexOf(event.target)
      const next=key==='Home'?items[0]:key==='End'?items.at(-1):
        items[i<0?(key==='ArrowUp'?items.length-1:0):(i+(key==='ArrowUp'?-1:1)+items.length)%items.length]
      next?.focus()
    })
    new MutationObserver(refresh).observe(select,{attributes:true,attributeFilter:['disabled'],childList:true,characterData:true,subtree:true})
    refresh()
  }
  const refresh=()=>{for(const update of refreshers)update()}
  dialog.addEventListener('change',refresh)
  dialog.addEventListener('pointerdown',event=>{
    if(!event.target.closest('.sky-setting'))active?.()
  })
  return {refresh,close:()=>active?.()}
}
