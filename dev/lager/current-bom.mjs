// GA-03 · revision 3. M v2 was a separate historical 7-mat example.
// Keep the original catalogue (including offline R02 fixtures) untouched.
export const currentBomVersion=3

export function withCurrentBom(data) {
  const models=[...data.models]
  for (const id of ['M','P','C']) {
    if (models.some(m=>m.id===id && m.version===currentBomVersion)) continue
    const base=models.find(m=>m.id===id && m.version===1)
    if (!base) continue
    const next=structuredClone(base)
    next.version=currentBomVersion
    // S1 contains two vests. S2 already includes S1.
    next.items=next.items.filter(item=>item.id!=='vest')
    models.push(next)
  }
  return {...data,models}
}
