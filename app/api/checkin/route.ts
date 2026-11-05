import { createClient } from '@/utils/supabase/server'
import { saveCheckinToDb } from '@/lib/checkin-save'
import { isSameSite } from '@/lib/same-site'

// Recibe el guardado del check-in. Es una ruta propia (y no una accion de formulario) a
// proposito: el telefono manda el pedido y sigue navegando, y el guardado no depende de la
// pantalla en la que estes. La sesion la exige el proxy, y la base aplica RLS en cada consulta.

const json = (body: unknown, status = 200) => Response.json(body, { status })

export async function POST(request: Request) {
  if (!isSameSite(request)) {
    return json({ ok: false, error: 'Pedido no permitido.' }, 403)
  }

  let formData: FormData
  try {
    formData = await request.formData()
  } catch {
    return json({ ok: false, error: 'Los datos del check-in no son válidos.' }, 400)
  }

  try {
    const supabase = await createClient()
    return json(await saveCheckinToDb(supabase, formData))
  } catch {
    return json(
      { ok: false, error: 'No se pudo guardar el check-in. Probá de nuevo en unos minutos.' },
      500
    )
  }
}
