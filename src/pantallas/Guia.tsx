import type { ReactNode } from 'react'
import { Barra } from '../componentes'

function Tema({ titulo, icono, children, abierto }: { titulo: string; icono: string; children: ReactNode; abierto?: boolean }) {
  return (
    <details className="tarjeta" open={abierto} style={{ padding: 0 }}>
      <summary style={{ padding: 14, fontWeight: 600, cursor: 'pointer', listStyle: 'none', display: 'flex', gap: 10 }}>
        <span>{icono}</span><span style={{ flex: 1 }}>{titulo}</span><span className="suave">⌄</span>
      </summary>
      <div style={{ padding: '0 14px 14px', lineHeight: 1.5 }}>{children}</div>
    </details>
  )
}

export default function Guia() {
  return (
    <>
      <Barra titulo="Cómo se usa" atras />
      <div className="contenido">
        <Tema icono="🛒" titulo="Registrar una compra" abierto>
          <ol style={{ paddingLeft: 18, margin: 0 }}>
            <li>En <b>Compras</b>, toca el botón verde <b>＋</b>. Revisa la <b>fecha</b> y, si quieres cuadrar, escribe el <b>total de la factura</b>: la app te dice si <b>cuadra</b> con lo anotado.</li>
            <li>Toca <b>▥ Escanear</b> y pasa los productos uno por uno: cada código leído suena (bip) y se suma a la compra. Abajo ves el producto leído con su <b>cantidad</b> y <b>precio</b> para corregirlos ahí mismo. Para sumar otra unidad del mismo producto, vuelve a pasarlo después de 2 segundos. Toca <b>Listo</b> al terminar.</li>
            <li>Con el primer producto, la app pone sola la <b>tienda</b> y la <b>billetera</b> de la última vez que lo compraron. Puedes cambiarlas al final.</li>
            <li>Lo que no tiene código (verduras, servicios) agrégalo con <b>🔍 Buscar</b>. Los productos quedan en el orden en que los registras.</li>
            <li>El <b>precio</b> se llena con el último que pagaron en esa tienda: corrígelo si cambió. En verduras escribe los kilos con coma (ej. <i>1,5</i>).</li>
            <li>Baja hasta <b>Pago</b>: revisa tienda y billetera, y toca <b>Guardar compra</b>.</li>
          </ol>
          <p className="ayuda">Si cierras la app a mitad de la compra, el borrador queda guardado. Si un código no existe, la app te pide el nombre y el precio del producto y sigues escaneando. Al tocar una compra de la lista ves sus productos; para cambiarla toca <b>✎ Editar compra</b>.</p>
        </Tema>
        <Tema icono="💰" titulo="Registrar un ingreso (salario, reembolso…)">
          En <b>Billeteras</b> toca <b>💰 Ingreso</b> (o entra a una billetera y toca <b>Ingreso aquí</b>). Escribe el monto, a qué billetera entra y el tipo de ingreso.
        </Tema>
        <Tema icono="🔁" titulo="Mover plata entre billeteras">
          En <b>Billeteras</b> toca <b>🔁 Transferir</b>: elige de dónde sale y a dónde llega. Sirve para retirar del banco a efectivo, pasar a un ahorro, etc.
        </Tema>
        <Tema icono="🤝" titulo="La cuenta de Edna (lo que nos debe)">
          <p style={{ marginTop: 0 }}>Entra a la billetera <b>Edna</b>: arriba ves cuánto debe.</p>
          <ul style={{ paddingLeft: 18 }}>
            <li><b>Cobrar el mes</b>: repite los cobros del mes anterior (Netflix, YouTube, Duolingo) con fecha día 1. Puedes desmarcar o cambiar valores.</li>
            <li><b>Registrar pago</b>: cuando Edna les paga, elige a qué billetera llegó la plata.</li>
            <li>Si Edna paga algo por ustedes (ej. gasolina), regístralo como compra pagada con la billetera <b>Edna</b>.</li>
          </ul>
          Así los gastos del hogar muestran solo lo que de verdad les cuesta (ver <b>Resumen</b>).
        </Tema>
        <Tema icono="📅" titulo="Gastos programados (arriendo, SOAT…)">
          En <b>Más → Gastos programados</b> toca <b>＋</b> y elige el concepto (ej. <i>Arriendo</i>): la app llena sola a quién se le paga, el monto y la billetera según la última vez. Elige la frecuencia (cada mes, cada año…) y el día. Cuando pagues, toca el círculo <b>✓</b>: queda registrado como gasto con la fecha de hoy. Si el monto cambia cada vez (servicios), deja el monto vacío y la app te lo pregunta al marcarlo. Tocar de nuevo el ✓ deshace el pago.
        </Tema>
        <Tema icono="🐷" titulo="Ahorros programados">
          En <b>Más → Ahorros programados</b> toca <b>＋</b>, ponle nombre (ej. <i>Ahorro del mes</i>), elige de qué billetera <b>sale</b> la plata, a cuál <b>va</b>, el monto y la frecuencia. Cuando separes la plata, toca el círculo <b>✓</b>: queda registrada la <b>transferencia</b> entre las dos billeteras. Funciona igual que los gastos programados: el ✓ se reinicia en la siguiente cuota y si el monto cambia, la app te propone el último.
        </Tema>
        <Tema icono="📊" titulo="Resumen y presupuestos">
          En <b>Resumen</b> ves el mes: gastos del hogar, ingresos y balance, comparado con el mes anterior. Toca una categoría para ver cuánto fue a cada <b>subcategoría</b> (ej. Mercado › Comida, Aseo, Mecato), en qué productos se fue la plata y para ponerle un <b>presupuesto mensual</b>: la barra se pone amarilla al 85 % y roja si se pasa.
          <p className="ayuda">Con <b>Por día</b> ves qué días se compró y cuánto; elige una categoría (ej. Mercado) para ver solo esos días, y toca un día para ver sus compras.</p>
        </Tema>
        <Tema icono="📝" titulo="Lista de mercado">
          En <b>Compras</b> toca 📝 (o en <b>Más</b>). Agrega lo que falta; la app <b>sugiere</b> lo que ya les toca comprar según cada cuánto lo compran. Compártela por WhatsApp con 📤. Al registrar una compra con esos productos, se tachan solos.
        </Tema>
        <Tema icono="🍲" titulo="Recetas (en Más)">
          <b>¿Qué cocino hoy?</b> ordena las recetas según los ingredientes que compraron hace poco (no hay que anotar inventario). En cada receta ves el costo, los faltantes (y un botón para mandarlos a la lista) y <b>▶ Cocinar</b>: paso a paso, con temporizador y la pantalla siempre encendida. Al terminar, califica cómo quedó.
          <p className="ayuda">Para que calcule el costo, al editar la receta indica cuánto se usa de cada producto (ej. 0,5 kg de papa).</p>
        </Tema>
        <Tema icono="📦" titulo="Productos">
          En <b>Más → Productos</b>: busca o escanea, cambia nombre, categoría o foto, y mira el historial de precios por tienda (y dónde estuvo más barato). Si un producto ya no se compra, ocúltalo.
        </Tema>
        <Tema icono="📶" titulo="Sin internet">
          Todo se puede registrar sin señal. Arriba aparece <span className="chip alerta">Sin conexión</span> con los cambios pendientes; se suben solos al volver el internet. Lo que registra uno le aparece al otro al instante.
        </Tema>
        <Tema icono="🔄" titulo="¿Dónde quedó lo de AppSheet?">
          <ul style={{ paddingLeft: 18, margin: 0 }}>
            <li><b>Gastos</b> → ahora van dentro de cada <b>compra</b> (una factura con varios productos). El historial completo está en Compras; búscalo por tienda o producto.</li>
            <li><b>Productos</b> → Más → Productos.</li>
            <li><b>Billeteras</b> → igual, con saldos al día y sus movimientos.</li>
            <li><b>Gastos negativos de Edna</b> → ahora son <b>cobros</b> en su billetera.</li>
          </ul>
        </Tema>
        <Tema icono="📲" titulo="Instalarla en el celular">
          En Chrome: menú ⋮ → <b>Agregar a la pantalla principal</b> (o <b>Instalar app</b>). Queda con su ícono y la sesión abierta.
        </Tema>
      </div>
    </>
  )
}
