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
          Este documento explica cómo funcionan los planes de suscripción, los Tokens
          y los cobros relacionados con los servicios de asesor y agente dentro de
          Collexionis. Aplica de manera adicional a los{' '}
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
          <strong>Estado beta:</strong> durante la fase de pruebas cerradas los precios
          concretos y las cantidades de Tokens no están definidos. La plataforma
          registra telemetría auditable (consumos, rareza, disponibilidad, embudo de
          pago) para calibrar la política antes del lanzamiento público. Ningún usuario
          es cobrado automáticamente durante esta fase.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">1. Planes</h2>
        <p>
          Collexionis ofrece tres niveles de plan: <strong>FREE</strong>,{' '}
          <strong>PRO</strong> y <strong>ELITE</strong>. Cada plan define entitlements
          (por ejemplo, Tokens mensuales, número de colecciones, soporte prioritario)
          que se registran en el catálogo <code>EconomyPlan</code> con versión semántica
          y fecha de vigencia.
        </p>
        <p className="mt-3">
          Durante la beta, todos los entitlements específicos (precios, cantidades de
          tokens, comisiones) se publican como <em>null</em>; cuando sean definidos se
          publicará una nueva versión del plan y los usuarios recibirán notificación
          previa al cobro.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">2. Tokens</h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>Unidad contable:</strong> 1 Token = USD 0.001. Esta equivalencia
            se usa internamente para contabilidad y no implica que los Tokens sean
            convertibles en efectivo.
          </li>
          <li>
            <strong>Cómo se obtienen:</strong> asignación mensual según el plan,
            concesiones por logros (por ejemplo, <em>PIONNER</em>, ediciones aprobadas
            en el Wiki) y compras directas cuando la economía esté abierta.
          </li>
          <li>
            <strong>Cómo se consumen:</strong> por cada coincidencia generada por el
            asesor o el agente de búsqueda (servicios de matching determinista
            implementados con algoritmos internos, sin inteligencia artificial), y por
            publicaciones destacadas en el Marketplace.
          </li>
          <li>
            <strong>No son dinero / no reembolsables:</strong> los Tokens no generan intereses,
            no son transferibles entre cuentas, no son canjeables por efectivo y, una vez
            acreditados o consumidos, son <strong>no reembolsables</strong>. En la Unión Europea,
            el derecho de desistimiento de 14 días previsto en la Directiva 2011/83/UE
            (art. 16(m)) <em>no aplica</em> a contenidos digitales cuyo suministro haya comenzado
            con consentimiento expreso del consumidor y reconocimiento previo de la pérdida del
            derecho de desistimiento; en el momento de la compra se solicitará dicho
            consentimiento expreso. Las garantías legales por defecto del producto (Directiva
            (UE) 2019/770 sobre contenidos y servicios digitales) y los derechos imperativos del
            consumidor permanecen aplicables.
          </li>
          <li>
            <strong>Expiración y reajustes:</strong> los Tokens pueden expirar o reajustarse
            cuando cambie la política vigente, siempre con aviso previo conforme a la sección 7.
          </li>
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">
          3. Fórmula de costo (sensible a la escasez)
        </h2>
        <p>
          El costo de cada consumo se calcula con una fórmula que combina el costo real
          de infraestructura con señales específicas del universo Collexionis:
        </p>
        <div className="mt-3 rounded-md border border-border/60 bg-muted/30 p-4 font-mono text-xs leading-6 text-foreground/90">
          token_cost = base_infra × scarcity_multiplier × market_friction × margin
          <br />
          scarcity_multiplier = clamp(
          <br />
          &nbsp;&nbsp;1 + (1 − supply_ratio) × (1 − visibility_ratio) × (1 / max(rarity_score, 1)),
          <br />
          &nbsp;&nbsp;1.0, 5.0
          <br />
          )
        </div>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li>
            <strong>base_infra:</strong> costo mensual de los servicios de Render
            dividido entre el volumen estimado de coincidencias.
          </li>
          <li>
            <strong>rarity_score (rareza mundial):</strong> número total de copias
            conocidas del ítem en el universo Collexionis. Valores menores encarecen
            la búsqueda.
          </li>
          <li>
            <strong>supply_ratio (disponibilidad):</strong> proporción de unidades
            repetidas en inventarios de usuarios activos. Mayor disponibilidad reduce
            el precio.
          </li>
          <li>
            <strong>visibility_ratio (frecuencia):</strong> función exponencial sobre
            los días desde la última vez que el ítem fue listado. Mayor visibilidad
            reciente reduce el precio.
          </li>
          <li>
            <strong>market_friction y margin:</strong> multiplicadores operativos que
            reflejan la fricción del matchmaking y el margen de la plataforma;
            configurables por política versionada.
          </li>
          <li>
            <strong>Clamp [1.0, 5.0]:</strong> ningún consumo individual puede superar
            5× el costo base, incluso para ítems ultra raros.
          </li>
        </ul>
        <p className="mt-3 text-sm text-muted-foreground">
          <strong>Decisiones automatizadas (RGPD Art. 22 / LGPD Art. 20):</strong> el cálculo del
          precio por consumo es un proceso automatizado de naturaleza puramente económica y
          determinista —todos los insumos quedan registrados y el resultado es reproducible—. No
          produce efectos jurídicos ni significativos sobre el usuario distintos del cobro
          informado <em>antes</em> de confirmar el consumo. Cualquier usuario puede solicitar a{' '}
          <a className="font-medium text-accent underline underline-offset-4" href={`mailto:${LEGAL_OPERATOR.contact.support}`}>{LEGAL_OPERATOR.contact.support}</a>
          {' '}una explicación detallada del cálculo aplicado, impugnar el precio si considera que
          existe error material y obtener revisión humana del caso (RGPD Art. 22(3)).
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">
          4. Trazabilidad y reversibilidad
        </h2>
        <p>
          Cada consumo queda registrado en el libro mayor <code>EconomyTokenLedger</code>{' '}
          junto con los insumos exactos usados en el cálculo
          (<code>rarityScore</code>, <code>supplyRatio</code>,{' '}
          <code>visibilityRatio</code>, multiplicadores y versión de política). Esto
          permite recalcular precios históricos ante un cambio de política, sin pérdida
          de datos.
        </p>
        <p className="mt-3">
          En caso de error manifiesto (por ejemplo, un multiplicador mal configurado),
          el equipo podrá emitir ajustes manuales con categoría{' '}
          <code>ADJUSTMENT_MANUAL</code> indicando motivo y actor responsable.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">
          5. Pagos y facturación
        </h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>Proveedor principal:</strong> Stripe para cobros globales. En
            Colombia se habilitará PSE vía alianza de proveedores cuando el feature
            flag <code>FEATURE_PAYMENTS_LIVE</code> esté activo.
          </li>
          <li>
            <strong>Estado beta:</strong> todos los intentos de pago se registran en
            estado <code>SANDBOX</code>, no ejecutan cargos reales y se usan únicamente
            para medir el embudo de conversión. La pasarela de Stripe se inicializa en{' '}
            <em>test mode</em>, por lo que solo aceptan tarjetas de prueba documentadas por
            Stripe; cualquier intento con tarjeta real será rechazado por el procesador sin
            generar cargo. No se almacenan PAN ni datos sensibles de tarjeta en infraestructura
            de Collexionis (PCI DSS — SAQ A).
          </li>
          <li>
            <strong>Facturación:</strong> cuando se activen los cobros, cada pago
            exitoso generará una factura en <code>EconomyInvoice</code> con número
            consecutivo y PDF descargable.
          </li>
          <li>
            <strong>Reembolsos:</strong> las solicitudes se atienden a través de{' '}
            <a
              className="font-medium text-accent underline underline-offset-4"
              href={`mailto:${LEGAL_OPERATOR.contact.support}`}
            >
              {LEGAL_OPERATOR.contact.support}
            </a>{' '}
            dentro de los 14 días posteriores al cargo, de acuerdo con las leyes
            aplicables en la jurisdicción del usuario.
          </li>
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">
          6. Logros e incentivos
        </h2>
        <p>
          Los logros (por ejemplo <em>PIONNER</em>, primeras ediciones aprobadas en el
          Wiki, primeros intercambios completados) se registran en{' '}
          <code>EconomyAchievementUnlock</code> y pueden conceder Tokens cuando la
          economía esté abierta. Durante la beta los logros se registran y la acreditación de
          Tokens correspondiente queda pendiente; Collexionis se compromete a acreditar
          retroactivamente, sin costo, los Tokens generados durante la fase beta a las
          cuentas válidas y vigentes en el momento de la apertura comercial. Las cantidades
          definitivas se publicarán con la versión correspondiente del catálogo de planes.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">
          7. Cambios de política
        </h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            Los cambios de política se publican bajo versión semántica{' '}
            (<code>token-pricing.vX.Y.Z</code>) con fecha de vigencia.
          </li>
          <li>
            Cambios mayores (modificación de la fórmula o de los límites clamp) se
            anuncian con al menos 14 días de antelación para usuarios con plan pago.
          </li>
          <li>
            Versiones anteriores quedan archivadas y disponibles para auditoría.
          </li>
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">8. Contacto</h2>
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
