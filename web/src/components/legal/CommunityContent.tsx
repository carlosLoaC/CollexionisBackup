import { LegalPageShell } from '@/components/legal/LegalPageShell';
import { LEGAL_OPERATOR, LEGAL_VERSIONS } from '@/lib/legal-versions';
import Link from 'next/link';

export function CommunityContent({ embedded = false }: { embedded?: boolean } = {}) {
  const doc = LEGAL_VERSIONS.COMMUNITY;
  return (
    <LegalPageShell
      eyebrow="Collexionis Community"
      title={doc.title.es}
      updatedAt={doc.humanDate.es}
      embedded={embedded}
    >
      <section>
        <p>
          Collexionis es una comunidad global de coleccionistas. Para que el espacio sea útil y
          seguro, todos los usuarios se comprometen a cumplir estas Normas de Comunidad, además
          de los{' '}
          <Link href="/legal/terms" className="font-medium text-accent underline underline-offset-4">
            Términos y Condiciones
          </Link>{' '}
          y la{' '}
          <Link href="/legal/privacy" className="font-medium text-accent underline underline-offset-4">
            Política de Privacidad
          </Link>
          . El incumplimiento puede resultar en advertencias, retiro del contenido, suspensión
          temporal o cancelación definitiva de la cuenta, según la gravedad.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">1. Principios generales</h2>
        <ul className="list-disc space-y-2 pl-5">
          <li><strong>Respeto:</strong> trata a otros coleccionistas como esperarías ser tratado.</li>
          <li><strong>Autenticidad:</strong> representa tus colecciones e ítems con honestidad.</li>
          <li><strong>Legalidad:</strong> no publiques ni comercialices material que viole la ley aplicable.</li>
          <li><strong>Privacidad:</strong> no expongas datos personales de terceros sin consentimiento.</li>
          <li><strong>Buena fe:</strong> usa las herramientas (reportes, intercambios, chat) según su propósito.</li>
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">2. Contenido prohibido</h2>
        <p className="mb-3">
          Está prohibido publicar, ofrecer, intercambiar, comercializar o promover:
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>Discurso de odio, acoso y amenazas:</strong> ataques dirigidos contra
            personas o grupos por raza, origen étnico, nacionalidad, religión, género,
            orientación sexual, identidad de género, discapacidad o enfermedad; <em>doxxing</em>
            {' '}(divulgación pública intencional de identificadores privados —domicilio, teléfono,
            documento, ubicación en tiempo real, lugar de trabajo, etc.— con intención de acosar,
            extorsionar o poner en peligro a la persona); amenazas creíbles de violencia.
          </li>
          <li>
            <strong>Explotación sexual infantil (CSAM):</strong> tolerancia cero. El equipo de
            Trust &amp; Safety escala estos reportes en un plazo máximo de <strong>24 horas</strong>;
            el contenido se preserva en cuarentena técnica para autoridades competentes (en lugar
            de ser borrado de inmediato), la cuenta se cancela definitivamente y los hechos se
            reportan a la <strong>NCMEC CyberTipline</strong> (EE. UU.) y a las autoridades
            locales correspondientes (CAI / Policía Cibernética en Colombia, Polícia Federal en
            Brasil, INHOPE / autoridades nacionales en la UE). Aplicamos técnicas de detección
            por hash (PhotoDNA o equivalente) cuando estén disponibles a través de los
            proveedores de almacenamiento.
          </li>
          <li>
            <strong>Contenido sexual explícito</strong> o desnudez no solicitada, incluyendo
            material íntimo no consentido.
          </li>
          <li>
            <strong>Violencia gráfica,</strong> glorificación del terrorismo o extremismo
            violento, y organizaciones designadas por listas de sanciones internacionales.
          </li>
          <li>
            <strong>Autolesión y suicidio:</strong> contenido que promueva, incite o facilite
            conductas de autolesión o suicidio.
          </li>
          <li>
            <strong>Actividades ilegales:</strong> tráfico de drogas, armas, especies protegidas,
            bienes culturales expoliados, identidades falsas o cualquier bien de comercio
            prohibido o restringido en las jurisdicciones del comprador o del vendedor.
          </li>
          <li>
            <strong>Material falsificado:</strong> cromos, cartas, merchandising u objetos
            coleccionables que se presenten como oficiales sin serlo, reproducciones no
            autorizadas, o piezas con certificados adulterados. Estos casos pueden escalarse por
            la{' '}
            <Link href="/legal/dmca" className="font-medium text-accent underline underline-offset-4">
              Política DMCA
            </Link>
            .
          </li>
          <li>
            <strong>Fraude, estafas y suplantación:</strong> ventas falsas, phishing, estafas con
            pagos fuera de plataforma dirigidas a evadir protecciones, y cualquier intento de
            suplantar a otra persona, marca o entidad (incluido Collexionis).
          </li>
          <li>
            <strong>Spam y manipulación:</strong> cuentas múltiples fraudulentas, compra de
            reseñas, automatización para inflar métricas, publicaciones masivas sin relación con
            el coleccionismo.
          </li>
          <li>
            <strong>Malware y abuso técnico:</strong> enlaces a software malicioso, intentos de
            ingeniería inversa, explotación de vulnerabilidades, ataques de denegación, scraping
            no autorizado.
          </li>
          <li>
            <strong>Infracción de propiedad intelectual:</strong> uso no autorizado de obras
            protegidas, marcas, logotipos o diseños.
          </li>
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">3. Reglas específicas para intercambios y marketplace</h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            Describe los ítems con exactitud: estado, año, edición, condición real, defectos
            visibles. Las fotografías deben corresponder al ítem ofrecido.
          </li>
          <li>
            No manipules el precio de mercado mediante publicaciones coordinadas, wash trading o
            acuerdos para distorsionar la percepción de valor.
          </li>
          <li>
            Respeta el proceso de confirmación de intercambio y marca las operaciones como
            completadas únicamente cuando se hayan entregado realmente.
          </li>
          <li>
            Collexionis actúa como plataforma neutra: no es parte del contrato entre comprador y
            vendedor. Consulta los{' '}
            <Link href="/legal/marketplace" className="font-medium text-accent underline underline-offset-4">
              Términos del Marketplace
            </Link>{' '}
            para el detalle.
          </li>
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">4. Protección de menores</h2>
        <p>
          La edad mínima para usar Collexionis es <strong>16 años</strong> a nivel global. En
          jurisdicciones donde la ley exige una edad superior para el tratamiento de datos sin
          autorización parental, prevalece la norma local. Las cuentas detectadas de personas
          por debajo de la edad mínima serán suspendidas y sus datos eliminados conforme a la{' '}
          <Link href="/legal/privacy" className="font-medium text-accent underline underline-offset-4">
            Política de Privacidad
          </Link>
          .
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">5. Cómo reportar</h2>
        <p className="mb-3">
          Si detectas contenido o conducta que infrinja estas Normas:
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            Usa el botón de reporte disponible en cada publicación, mensaje o perfil cuando esté
            habilitado en tu versión de la app.
          </li>
          <li>
            Si el contenido implica un riesgo urgente (amenazas, menores, fraude activo),
            escríbenos directamente a{' '}
            <a
              className="font-medium text-accent underline underline-offset-4"
              href={`mailto:${LEGAL_OPERATOR.contact.abuse}?subject=Reporte%20urgente`}
            >
              {LEGAL_OPERATOR.contact.abuse}
            </a>
            .
          </li>
          <li>
            Para infracciones de propiedad intelectual, consulta la{' '}
            <Link href="/legal/dmca" className="font-medium text-accent underline underline-offset-4">
              Política DMCA
            </Link>
            .
          </li>
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">6. Acciones que podemos tomar</h2>
        <ul className="list-disc space-y-2 pl-5">
          <li><strong>Advertencia</strong> al usuario con instrucción de retirar o editar contenido.</li>
          <li><strong>Retiro o ocultamiento</strong> del contenido infractor.</li>
          <li><strong>Suspensión temporal</strong> de funcionalidades (publicar, mensajear, intercambiar).</li>
          <li><strong>Suspensión o cancelación</strong> definitiva de la cuenta.</li>
          <li>
            <strong>Reporte a autoridades</strong> cuando exista sospecha razonable de delito,
            especialmente en casos de CSAM, amenazas violentas, fraude o tráfico ilegal.
          </li>
        </ul>
        <p className="mt-3">
          Aplicamos las acciones de manera proporcional a la gravedad, reincidencia y contexto.
          En situaciones graves podemos actuar de inmediato sin advertencia previa.
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          <strong>Reportes de mala fe:</strong> el uso reiterado de los canales de reporte para
          hostigar, censurar contenido legítimo o saturar la moderación puede dar lugar a
          restricción de la función de reportes, suspensión temporal o, en casos de mala fe
          manifiesta, cancelación de la cuenta del denunciante.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">7. Apelación</h2>
        <p>
          Si consideras que una decisión fue errónea, puedes presentar una apelación escribiendo a{' '}
          <a
            className="font-medium text-accent underline underline-offset-4"
            href={`mailto:${LEGAL_OPERATOR.contact.legal}?subject=Apelaci%C3%B3n%20de%20moderaci%C3%B3n`}
          >
            {LEGAL_OPERATOR.contact.legal}
          </a>{' '}
          dentro de los <strong>30 días</strong> siguientes a la notificación. Las apelaciones se
          revisan por personas distintas a quienes tomaron la decisión original y se resuelven con
          decisión motivada por escrito en un plazo máximo de <strong>15 días hábiles</strong>. Si
          el usuario sigue inconforme, puede acudir a las vías de resolución extrajudicial o
          autoridades competentes de su jurisdicción de residencia (incluyendo, para usuarios en
          la UE, los órganos certificados de resolución extrajudicial conforme al art. 21 del
          Reglamento (UE) 2022/2065 — DSA).
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">8. Cambios a estas Normas</h2>
        <p>
          Podemos actualizar estas Normas para reflejar cambios legales, de producto o de
          política. Cuando el cambio sea material, publicaremos la nueva versión con su fecha de
          entrada en vigor y avisaremos dentro de la app o por correo electrónico con al menos{' '}
          <strong>30 días</strong> de anticipación, salvo que la urgencia (fraude activo,
          amenazas a la seguridad) justifique una aplicación inmediata.
        </p>
      </section>
    </LegalPageShell>
  );
}
