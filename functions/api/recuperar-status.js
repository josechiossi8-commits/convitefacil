// Consulta somente de leitura de UMA order de teste fixada no ambiente privado.
// Não emite comprovante, não libera produto e nunca cria ou altera pagamentos.
import {guard, authorized, readJson, reply, validRef, validMoney} from '../_seguranca.js';
export async function onRequestPost({request,env}) {
  const error=guard(request,env); if(error) return error;
  if(!await authorized(request,env)) return reply({error:'Não autorizado'},401);
  try { const body=await readJson(request); if(Object.keys(body).length) throw Error(); }
  catch {return reply({error:'Dados inválidos'},400);}
  const id=env.RECOVERY_TEST_ORDER_ID, ref=env.RECOVERY_TEST_REFERENCE, seller=env.RECOVERY_TEST_SELLER_ID;
  if(env.RECOVERY_TEST_ENABLED!=='yes' || typeof id!=='string' || !/^ORDTST[A-Za-z0-9_-]{3,85}$/.test(id) || !validRef(ref) || typeof seller!=='string' || !/^[0-9]{1,24}$/.test(seller)) return reply({error:'Consulta do pedido anterior não configurada'},503);
  let stage='credencial';
  try {
    const token=env.MP_TEST_ACCESS_TOKEN_PAI;
    // O prefixo APP_USR também pode identificar produção: o ambiente de teste
    // deve ser confirmado pelo responsável, nunca inferido pelo prefixo.
    if(typeof token!=='string' || !/^(?:TEST|APP_USR)-[\x21-\x7e]+$/.test(token)) return reply({error:'Credencial indisponível ou formato não reconhecido'},502);
    stage='tempo';
    const signal=AbortSignal.timeout(8000);
    stage='cabecalho';
    const headers=new Headers({'Authorization':'Bearer '+token,'Accept':'application/json'});
    stage='rede';
    // Preview: manual não envia a credencial a um redirecionamento.
    const r=await fetch('https://api.mercadopago.com/v1/orders/'+encodeURIComponent(id),{method:'GET',redirect:'manual',signal,headers});
    stage='resposta';
    if(!r.ok) {
      if(r.status===404) {
        try {
          const me=await fetch('https://api.mercadolibre.com/users/me',{method:'GET',redirect:'manual',signal:AbortSignal.timeout(8000),headers});
          if(me.ok) {
            const user=await me.json();
            if(user && user.id != null) return reply({error:'Pedido não encontrado; vendedor configurado '+(String(user.id)===seller?'corresponde à credencial':'não corresponde à credencial')},502);
          }
        } catch {}
      }
      return reply({error:'Mercado Pago respondeu HTTP '+r.status+' (diagnóstico vendedor 2)'},502);
    }
    const o=await r.json();
    if(!o || o.id!==id || o.external_reference!==ref || String(o.user_id)!==seller || !validMoney(o) || typeof o.status!=='string' || !/^[a-z_]{1,40}$/.test(o.status)) return reply({error:'Dados não verificados ou divergentes'},502);
    return reply({status:o.status,status_detail:typeof o.status_detail==='string'&&/^[a-z_]{1,40}$/.test(o.status_detail)?o.status_detail:null,amount:'5.00',currency:'BRL',notice:'Consulta informativa. Não recupera comprovante nem libera convite.'});
  } catch (e) {const name=['TypeError','TimeoutError','AbortError','SyntaxError'].includes(e?.name)?e.name:'outro'; return reply({error:'Consulta indisponível ('+stage+', '+name+')'},502);}
}
