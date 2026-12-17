import {connection,readConnection} from './local.mjs'
import {transactionDesk} from './transaction.mjs'
export async function openInnoDesk({socket=process.env.HB_DEV_SOCKET,actor='dev',
    rights=['read','plan','handover','inspect','stock'],now=Date.now,lockTimeout=3}={}) {
  return transactionDesk({actor,rights,now,lockTimeout,
    acquire:readOnly=>readOnly ? readConnection(socket) : connection(socket)})
}
