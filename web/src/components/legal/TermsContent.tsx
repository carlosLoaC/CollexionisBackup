import { LegalPageShell } from '@/components/legal/LegalPageShell';

export function TermsContent({ embedded = false }: { embedded?: boolean } = {}) {
  return (
    <LegalPageShell
      eyebrow="Collexionis Legal"
      title="Términos y Condiciones"
      updatedAt="1 de abril de 2026"
      embedded={embedded}
    >
      <section>
        <p>
          Estos Términos y Condiciones regulan el acceso y uso de la plataforma Collexionis, su
          aplicación móvil y los servicios asociados. Al crear una cuenta o usar el servicio,
          aceptas estos términos en su totalidad. Si no estás de acuerdo con alguna parte de ellos,
          no debes usar la plataforma.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">1. Aceptación y vigencia</h2>
        <p>
          El uso de Collexionis implica la aceptación de estos Términos, de la{' '}
          <a className="font-medium text-accent underline underline-offset-4" href="/legal/privacy">
            Política de Privacidad
          </a>
          {' '}vigente y de cualquier política específica publicada para determinadas funciones.
          Estos términos constituyen un acuerdo vinculante entre tú y Collexionis.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">2. Naturaleza del servicio</h2>
        <p>
          Collexionis es una plataforma digital orientada a coleccionistas, comunidades, comercios
          y organizaciones. Permite gestionar inventarios, exhibir colecciones, participar en
          intercambios, colaborar alrededor de catálogos y reputación verificable, y acceder a
          funciones de wiki, social y comercio entre usuarios.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">3. Elegibilidad y edad mínima</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            La plataforma está dirigida a personas mayores de <strong>13 años</strong>. Los usuarios
            entre 13 y 17 años deben contar con el consentimiento y supervisión de su padre, madre
            o tutor legal. Ciertas funciones (como transacciones económicas) están restringidas a
            mayores de 18 años o a quien tenga capacidad legal suficiente.
          </li>
          <li>No están permitidas cuentas de personas menores de 13 años.</li>
          <li>Debes proporcionar información veraz, actualizada y completa al registrarte.</li>
          <li>Podemos solicitar verificaciones adicionales de identidad, propiedad o cumplimiento legal.</li>
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">4. Cuenta y seguridad</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Eres el único responsable de la confidencialidad de tus credenciales de acceso.</li>
          <li>Eres responsable de toda la actividad ejecutada desde tu cuenta.</li>
          <li>Debes notificarnos de inmediato a <a className="font-medium text-accent underline underline-offset-4" href="mailto:collexionis@outlook.com">collexionis@outlook.com</a> si detectas accesos no autorizados o incidentes de seguridad.</li>
          <li>No puedes ceder, vender ni transferir tu cuenta a terceros.</li>
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">5. Contenido del usuario y propiedad intelectual</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Conservas los derechos sobre el contenido que creas, pero otorgas a Collexionis una licencia no exclusiva, global, libre de regalías para mostrar, almacenar y procesar dicho contenido con el fin de operar el servicio.</li>
          <li>No puedes publicar contenido ilegal, difamatorio, fraudulento, ofensivo ni que infrinja derechos de propiedad intelectual de terceros.</li>
          <li>Los signos distintivos, interfaces, algoritmos, diseños y materiales de Collexionis están protegidos por propiedad intelectual y no pueden reproducirse sin autorización expresa.</li>
          <li>Si Collexionis recibe una reclamación válida de infracción respecto a tu contenido, podemos retirarlo sin previo aviso.</li>
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">6. Operaciones dentro de la plataforma</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Todo listado, inventario u oferta debe representar fielmente el activo real que corresponde.</li>
          <li>La veracidad de publicaciones, estado físico, procedencia legal y disponibilidad recae exclusivamente en quien las crea.</li>
          <li>Podemos moderar, suspender o retirar contenido o cuentas que representen un riesgo operativo, legal o de seguridad para usuarios o la plataforma.</li>
          <li>Collexionis no asume responsabilidad por las transacciones entre usuarios, ni actúa como parte en operaciones comerciales entre ellos.</li>
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">7. Tokens, bienes virtuales y compras dentro de la app</h2>
        <p>
          Collexionis puede ofrecer tokens u otros bienes virtuales para acceder a funciones
          premium (como búsquedas automatizadas). Los bienes virtuales no tienen valor monetario
          fuera de la plataforma, no son canjeables por dinero y no son transferibles salvo que se
          indique lo contrario expresamente. Las compras de bienes virtuales se procesan a través
          de Google Play Billing (Android) o Apple App Store (iOS); el reembolso se rige por las
          políticas de la tienda correspondiente. Cuando sea aplicable, se presentarán los detalles
          de precio, descripción y condiciones antes de confirmar la compra.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">8. Pagos, comisiones y procesadores externos</h2>
        <p>
          Cuando existan pagos entre usuarios, comisiones por transacción o servicios de pago de
          terceros, estos podrán estar sujetos a términos adicionales. El uso de dichos servicios
          implica también la aceptación de sus propias políticas. Collexionis no almacena datos
          de tarjetas de pago; este procesamiento lo realizan los proveedores de pago certificados
          que se utilicen.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">9. Conducta aceptable</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>No debes usar Collexionis para actividades ilícitas, fraudulentas, engañosas o abusivas.</li>
          <li>No debes intentar vulnerar la seguridad, disponibilidad, integridad o rendimiento del sistema.</li>
          <li>No debes suplantar identidades ni manipular la reputación, historial o trazabilidad de terceros.</li>
          <li>No debes extraer, copiar o redistribuir datos de la plataforma mediante automatizaciones no autorizadas (scraping).</li>
          <li>El incumplimiento de estas reglas puede resultar en suspensión o cancelación permanente de la cuenta, además de las acciones legales que correspondan.</li>
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">10. Suspensión y terminación</h2>
        <p>
          Podemos suspender, restringir o cancelar cuentas cuando exista incumplimiento de estos
          términos, riesgo de fraude, amenaza a otros usuarios, exigencia de autoridad legal
          competente o necesidad razonable de protección de la plataforma. Intentaremos notificarte
          cuando sea posible, salvo en casos donde el aviso previo pudiera agravar el riesgo.
        </p>
        <p className="mt-2">
          Puedes eliminar tu cuenta en cualquier momento siguiendo el proceso descrito en{' '}
          <a className="font-medium text-accent underline underline-offset-4" href="/legal/account-deletion">
            Solicitud de Eliminación de Cuenta
          </a>
          .
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">11. Limitación de responsabilidad</h2>
        <p>
          Collexionis se ofrece sobre la base del mejor esfuerzo. En la medida permitida por la
          ley aplicable, no garantizamos disponibilidad ininterrumpida ni asumimos responsabilidad
          por daños indirectos, incidentales, especiales o derivados del uso o la imposibilidad de
          uso de la plataforma. Las responsabilidades directas reconocidas en la{' '}
          <strong>Ley 1480 de 2011</strong> (Estatuto del Consumidor, Colombia) y en la normativa
          equivalente aplicable no quedan excluidas por esta cláusula.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">12. Ley aplicable y resolución de disputas</h2>
        <p>
          Estos Términos se rigen por las leyes de la <strong>República de Colombia</strong>. Para
          disputas de usuario derivadas del uso de la app en otros países, también aplica la
          normativa de protección al consumidor de la jurisdicción del usuario cuando así lo exija
          la ley local. Antes de acudir a cualquier instancia legal, las partes intentarán resolver
          la disputa de buena fe por vía escrita (contacto: collexionis@outlook.com).
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">13. Cambios a estos términos</h2>
        <p>
          Podemos actualizar estos términos para reflejar cambios regulatorios, operativos o de
          producto. Cuando sea material, notificaremos a los usuarios con antelación razonable.
          La versión publicada en esta URL será la vigente desde su fecha de actualización.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">14. Contacto</h2>
        <p>
          Para preguntas legales o contractuales escribe a{' '}
          <a className="font-medium text-accent underline underline-offset-4" href="mailto:collexionis@outlook.com">
            collexionis@outlook.com
          </a>
          .
        </p>
      </section>
    </LegalPageShell>
  );
}
