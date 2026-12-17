// Populate a historical state only with the separately built predecessor.
// There is no flag or alternate entry in the application.
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
export async function legacySite(){
  if(!process.env.HB_LEGACY_PACKAGE) throw Error('HB_LEGACY_PACKAGE muss auf das lokale Vorgängerpaket zeigen.')
  return (await import(pathToFileURL(resolve(process.env.HB_LEGACY_PACKAGE,'booking-site.mjs')))).default
}

export async function legacyModule(name) {
  if(!process.env.HB_LEGACY_SOURCE) throw Error('HB_LEGACY_SOURCE muss auf den gebauten Vorgänger zeigen.')
  return import(pathToFileURL(resolve(process.env.HB_LEGACY_SOURCE,'dev',name+'.mjs')))
}
