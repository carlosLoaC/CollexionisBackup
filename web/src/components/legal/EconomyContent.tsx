import { LegalPageShell } from '@/components/legal/LegalPageShell';
import { LEGAL_OPERATOR, LEGAL_VERSIONS } from '@/lib/legal-versions';
import Link from 'next/link';

export function EconomyContent({ embedded = false }: { embedded?: boolean } = {}) {
  const doc = LEGAL_VERSIONS.ECONOMY;
  return (
    <LegalPageShell
      eyebrow="Collexionis Economy"
      title={doc.title.es}
      updatedAt={doc.humanDate.es}
      embedded={embedded}
    >
      <section>
        <p>
          Este documento explica cómo funcionan los planes de suscripción, los Tokens y los
          cobros por los servicios de <strong>Asesor</strong> y <strong>Agente</strong> dentro
          de Collexionis. Aplica de manera adicional a los{' '}
          <Link href="/legal/terms" className="font-medium text-accent underline underline-offset-4">
            Términos y Condiciones
          </Link>{' '}
          y a los{' '}
          <Link href="/legal/marketplace" className="font-medium text-accent underline underline-offset-4">
            Términos del Marketplace
          </Link>
          .
        </p>
        <p className="mt-3 rounded-md border border-border/60 bg-muted/30 p-4 text-sm">
          <strong>Versión 1.0.0 — lanzamiento público.</strong> Los precios y cantidades de
          Tokens descritos aquí son los aplicables desde el {doc.humanDate.es}. Cualquier
          cambio mayor se publicará con al menos 14 días de antelación y aviso previo en la app
          para usuarios con plan pago.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">1. Planes</h2>
        <p className="mb-3">
          Collexionis ofrece cuatro niveles. Cada plan otorga una asignación mensual de Tokens
          que <strong>se reinicia al inicio de cada ciclo de facturación</strong> (no
          acumulable, sin rollover) y se registra en el catálogo <code>EconomyPlan</code> con
          versión semántica y fecha de vigencia.
        </p>
        <div className="overflow-x-auto rounded-md border border-border/60">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/40 text-foreground">
              <tr>
                <th className="px-3 py-2">Plan</th>
                <th className="px-3 py-2">Tokens / mes</th>
                <th className="px-3 py-2">Acumula</th>
                <th className="px-3 py-2">Notas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              <tr>
                <td className="px-3 py-2 font-medium">FREE</td>
                <td className="px-3 py-2">0</td>
                <td className="px-3 py-2">No</td>
                <td className="px-3 py-2">Para activar Asesor/Agente se requiere bundle o upgrade.</td>
              </tr>
              <tr>
                <td className="px-3 py-2 font-medium">PIONEER (logro)</td>
                <td className="px-3 py-2">500</td>
                <td className="px-3 py-2">No</td>
                <td className="px-3 py-2">Grant vitalicio para los primeros 5 000 registros verificados. Se suma a cualquier plan.</td>
              </tr>
              <tr>
                <td className="px-3 py-2 font-medium">PLUS</td>
                <td className="px-3 py-2">2 000</td>
                <td className="px-3 py-2">No</td>
                <td className="px-3 py-2">Suscripción de entrada.</td>
              </tr>
              <tr>
                <td className="px-3 py-2 font-medium">PRO</td>
                <td className="px-3 py-2">3 000</td>
                <td className="px-3 py-2">No</td>
                <td className="px-3 py-2">Incluye Agente y experiencia sin publicidad.</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-sm text-muted-foreground">
          <strong>No acumulación:</strong> los Tokens de la asignación mensual de cada plan, y
          los del grant PIONEER, expiran al final de cada ciclo de facturación. Los Tokens
          adquiridos por separado mediante <em>bundles</em> con dinero real <strong>no expiran</strong> con el ciclo (su vigencia se rige por el catálogo de bundles publicado en{' '}
          <code>SystemSetting tokens.bundle_catalog</code>).
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">2. Tokens</h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>Unidad contable:</strong> 1 Token = USD 0.005 (~COP 20). Equivalencia
            contable interna, no implica que los Tokens sean convertibles en efectivo.
          </li>
          <li>
            <strong>Cómo se obtienen:</strong> asignación mensual del plan, grant del logro
            PIONEER, concesiones por logros adicionales (ediciones aprobadas en el Wiki,
            intercambios completados) y compra directa de bundles.
          </li>
          <li>
            <strong>Cómo se consumen:</strong> al activar el Asesor o el Agente sobre una
            entrada de wishlist (servicios de matching determinista internos, sin inteligencia
            artificial) y por publicaciones destacadas en el Marketplace.
          </li>
          <li>
            <strong>No son dinero / política de devolución:</strong> los Tokens no generan
            intereses, no son transferibles entre cuentas y no son canjeables por efectivo. Sí
            son <strong>parcialmente reembolsables al wallet</strong> cuando se desactiva un
            protector, según la tabla de devolución de la sección 5. En la Unión Europea, el
            derecho de desistimiento de 14 días previsto en la Directiva 2011/83/UE (art. 16(m))
            <em> no aplica</em> a contenidos digitales cuyo suministro haya comenzado con
            consentimiento expreso del consumidor; al activar un protector se solicitará dicho
            consentimiento. Las garantías de la Directiva (UE) 2019/770 y los derechos
            imperativos del consumidor permanecen aplicables.
          </li>
          <li>
            <strong>Expiración:</strong> los Tokens de asignación mensual y los del grant
            PIONEER expiran al cierre del ciclo. Los Tokens comprados por bundle no expiran con
            el ciclo. Cambios materiales se notifican con 14 días de antelación.
          </li>
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">
          3. Fórmula de costo (sensible a rareza, oferta y visibilidad)
        </h2>
        <p>
          El costo por activación combina el costo real de infraestructura con tres señales
          específicas del universo Collexionis. La rareza pesa en escala <em>logarítmica</em>{' '}
          para reflejar la percepción del coleccionista (pasar de 1 000 000 a 100 000 copias se
          siente similar a pasar de 100 000 a 10 000).
        </p>
        <div className="mt-3 rounded-md border border-border/60 bg-muted/30 p-4 font-mono text-xs leading-6 text-foreground/90">
          rarity_factor = clamp( (7 − log10(worldCount)) / 7, 0, 1 )
          <br />
          scarcity_multiplier = clamp(
          <br />
          &nbsp;&nbsp;1 + 5 × rarity_factor × (1 − supply_ratio) × (1 − visibility_ratio),
          <br />
          &nbsp;&nbsp;1.0, 6.0
          <br />
          )
          <br />
          scarcity_cost_usd = base_infra × scarcity_multiplier × market_friction × margin × action_intensity
          <br />
          final_cost_usd = market_value_usd &gt; 0
          <br />
          &nbsp;&nbsp;? min( scarcity_cost_usd, market_value_usd × cap_pct )
          <br />
          &nbsp;&nbsp;: scarcity_cost_usd
          <br />
          tokens = max( floor[action], round(final_cost_usd / 0.005) )
        </div>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li>
            <strong>base_infra = USD 0.005:</strong> costo de infraestructura por match
            (Render + base de datos), revisado trimestralmente.
          </li>
          <li>
            <strong>rarity_factor (rareza):</strong> en [0, 1]. <code>0</code> = ítem ultra
            común (≥ 10 millones de copias); <code>1</code> = ítem único (1 copia conocida).
          </li>
          <li>
            <strong>supply_ratio (oferta):</strong> unidades repetidas en inventarios sobre
            coleccionistas activos. Mayor oferta abarata.
          </li>
          <li>
            <strong>visibility_ratio (frecuencia):</strong> decaimiento exponencial sobre los
            días desde el último listado en el Marketplace (vida media 30 días). Mayor
            visibilidad reciente abarata.
          </li>
          <li>
            <strong>market_friction = 1.1, margin = 4.5:</strong> multiplicadores operativos
            calibrados por política versionada.
          </li>
          <li>
            <strong>action_intensity:</strong> Asesor = 1×, Agente = 3× (el Agente ejecuta más
            operaciones de matching).
          </li>
          <li>
            <strong>Clamp [1.0, 6.0]:</strong> ningún consumo individual puede superar 6× el
            costo base, incluso para ítems únicos.
          </li>
          <li>
            <strong>Pisos por acción:</strong> Asesor ≥ 5 Tokens, Agente ≥ 15 Tokens por
            activación.
          </li>
        </ul>
        <p className="mt-3 rounded-md border border-emerald-500/30 bg-emerald-500/5 p-4 text-sm">
          <strong>Cláusula de justicia:</strong> cuando existe una mediana de venta confiable
          (últimos 90 días en el Marketplace), el cobro final nunca excede el{' '}
          <strong>12% del valor de mercado</strong> para Asesor ni el{' '}
          <strong>35% del valor de mercado</strong> para Agente. Esto garantiza que el costo
          del servicio nunca supere el precio promedio del ítem.
        </p>
        <p className="mt-3 text-sm text-muted-foreground">
          <strong>Decisiones automatizadas (RGPD Art. 22 / LGPD Art. 20):</strong> el cálculo
          del precio es un proceso automatizado de naturaleza puramente económica y
          determinista —todos los insumos quedan registrados y el resultado es reproducible—.
          No produce efectos jurídicos ni significativos sobre el usuario distintos del cobro
          informado <em>antes</em> de confirmar la activación. Cualquier usuario puede solicitar
          a{' '}
          <a className="font-medium text-accent underline underline-offset-4" href={`mailto:${LEGAL_OPERATOR.contact.support}`}>{LEGAL_OPERATOR.contact.support}</a>
          {' '}una explicación detallada del cálculo aplicado, impugnar el precio si considera
          que existe error material y obtener revisión humana (RGPD Art. 22(3)).
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">
          4. Trazabilidad y reversibilidad
        </h2>
        <p>
          Cada consumo queda registrado en <code>EconomyTokenLedger</code> junto con los
          insumos exactos usados en el cálculo (<code>rarityScore</code>,{' '}
          <code>rarityFactor</code>, <code>supplyRatio</code>, <code>visibilityRatio</code>,{' '}
          <code>marketValueUsd</code>, multiplicadores, <code>actionType</code>,
          <code> floorTokensApplied</code> y versión de política). Esto permite recalcular
          precios históricos ante cualquier cambio de política, sin pérdida de datos.
        </p>
        <p className="mt-3">
          En caso de error manifiesto, el equipo puede emitir ajustes manuales con categoría{' '}
          <code>ADJUSTMENT_MANUAL</code> indicando motivo y actor responsable, o devolver el
          100% del cargo con razón <code>CREDIT_REFUND_ADVISOR</code> /{' '}
          <code>CREDIT_REFUND_AGENT</code>.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">
          5. Política de devolución al desactivar un protector
        </h2>
        <p className="mb-3">
          Cuando un usuario desactiva el Asesor o el Agente sobre una entrada de wishlist (o la
          elimina mientras el protector está activo), Collexionis devuelve Tokens al wallet
          según el tiempo transcurrido desde la activación:
        </p>
        <div className="overflow-x-auto rounded-md border border-border/60">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/40 text-foreground">
              <tr>
                <th className="px-3 py-2">Tiempo desde activación</th>
                <th className="px-3 py-2">Devolución</th>
                <th className="px-3 py-2">Etiqueta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              <tr>
                <td className="px-3 py-2">≤ 24 horas</td>
                <td className="px-3 py-2">100%</td>
                <td className="px-3 py-2"><code>mistake_cancel</code></td>
              </tr>
              <tr>
                <td className="px-3 py-2">24 h – 7 días</td>
                <td className="px-3 py-2">50%</td>
                <td className="px-3 py-2"><code>early_cancel</code></td>
              </tr>
              <tr>
                <td className="px-3 py-2">7 – 30 días</td>
                <td className="px-3 py-2">0%</td>
                <td className="px-3 py-2"><code>month_consumed</code></td>
              </tr>
              <tr>
                <td className="px-3 py-2">&gt; 30 días</td>
                <td className="px-3 py-2">0%</td>
                <td className="px-3 py-2"><code>expired_cycle</code></td>
              </tr>
            </tbody>
          </table>
        </div>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm">
          <li>
            Las devoluciones se acreditan al wallet del usuario en{' '}
            <code>EconomyTokenLedger</code> con razón <code>CREDIT_REFUND_ADVISOR</code> o{' '}
            <code>CREDIT_REFUND_AGENT</code>.
          </li>
          <li>
            Si el cargo original consumió Tokens del grant <strong>PIONEER</strong> y el ciclo
            ya rotó, la devolución se pierde: la regla de no acumulación tiene precedencia.
          </li>
          <li>
            Si el usuario activó → desactivó → reactivó dentro del mismo ciclo, la segunda
            activación cobra el monto completo otra vez (no hay re-trial gratuito acumulable).
          </li>
          <li>
            Las desactivaciones <strong>forzadas por Collexionis</strong> (suspensión de
            cuenta, retiro del ítem del catálogo, error material del cálculo) devuelven el{' '}
            <strong>100%</strong> sin importar el tiempo transcurrido.
          </li>
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">
          6. Pagos y facturación
        </h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>Proveedor principal:</strong> Stripe para cobros globales. En Colombia se
            habilitará PSE vía alianza de proveedores cuando el feature flag{' '}
            <code>FEATURE_PAYMENTS_LIVE</code> esté activo.
          </li>
          <li>
            <strong>Estado de la pasarela:</strong> durante la fase de cobros sandbox, los
            intentos de pago se registran en estado <code>SANDBOX</code> y no ejecutan cargos
            reales. Stripe se inicializa en <em>test mode</em>; cualquier tarjeta real será
            rechazada por el procesador sin generar cargo. No se almacenan PAN ni datos
            sensibles de tarjeta en infraestructura de Collexionis (PCI DSS — SAQ A).
          </li>
          <li>
            <strong>Facturación:</strong> cada pago exitoso genera una factura en{' '}
            <code>EconomyInvoice</code> con número consecutivo y PDF descargable.
          </li>
          <li>
            <strong>Reembolsos sobre dinero real:</strong> las solicitudes de devolución de
            pagos en efectivo se atienden a través de{' '}
            <a
              className="font-medium text-accent underline underline-offset-4"
              href={`mailto:${LEGAL_OPERATOR.contact.support}`}
            >
              {LEGAL_OPERATOR.contact.support}
            </a>{' '}
            dentro de los 14 días posteriores al cargo, de acuerdo con la ley aplicable. La
            devolución de Tokens <em>al wallet</em> se rige por la sección 5; la devolución de
            dinero a la tarjeta o cuenta se rige por las políticas del procesador.
          </li>
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">
          7. Logros e incentivos
        </h2>
        <p>
          Los logros (<em>PIONEER</em>, primeras ediciones aprobadas en el Wiki, primeros
          intercambios completados) se registran en <code>EconomyAchievementUnlock</code> y
          conceden Tokens según el catálogo vigente. El grant del logro PIONEER (500 Tokens) se
          acredita en el momento del desbloqueo y se reinicia a 500 al inicio de cada ciclo
          mientras el logro permanezca vigente.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">
          8. Cambios de política
        </h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            Los cambios se publican bajo versión semántica{' '}
            (<code>token-pricing.vX.Y.Z</code>) con fecha de vigencia.
          </li>
          <li>
            Cambios mayores (fórmula, bounds, entitlements) se anuncian con al menos 14 días
            de antelación para usuarios con plan pago, con banner in-app previo.
          </li>
          <li>
            Las versiones anteriores quedan archivadas y disponibles para auditoría.
          </li>
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">9. Contacto</h2>
        <p>
          Preguntas sobre planes, Tokens o facturación:{' '}
          <a
            className="font-medium text-accent underline underline-offset-4"
            href={`mailto:${LEGAL_OPERATOR.contact.support}`}
          >
            {LEGAL_OPERATOR.contact.support}
          </a>
          . Consultas legales:{' '}
          <a
            className="font-medium text-accent underline underline-offset-4"
            href={`mailto:${LEGAL_OPERATOR.contact.legal}`}
          >
            {LEGAL_OPERATOR.contact.legal}
          </a>
          .
        </p>
      </section>
    </LegalPageShell>
  );
}
