// components/seccions/VitrinaSection.tsx
'use client'

export default function VitrinaSeccion() {
  return (
    <section
      className="
        snap-start              /* Punto de snap al inicio */
        flex-shrink-0           /* No encoge en scroll-container */
        w-screen h-screen       /* Ocupa 100% de ancho y alto de viewport */
        flex flex-col           /* Layout vertical */
        items-center            /* Centrado horizontal */
        justify-center          /* Centrado vertical */
        bg-collex-background    /* Fondo personalizado */
        text-collex-text        /* Color de texto personalizado */
        px-6                    /* Padding horizontal */
        space-y-16              /* Separación vertical entre bloques */
      "
    >
      {/* Título y descripción centrados */}
      <div className="text-center max-w-2xl">
        <h2 className="text-3xl font-serif font-bold text-collex-primary">
          Tu vitrina de tesoros
        </h2>
        <p className="mt-4">
          Presume tus colecciones más preciadas con diseño atemporal, exposición elegante y organización modular.
        </p>
      </div>

      {/* Grid de objetos */}
      <div className="grid gap-6 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 max-w-6xl w-full">
        {[1, 2, 3].map((item) => (
          <div
            key={item}
            className="
              bg-white
              rounded-xl
              shadow-md
              overflow-hidden
              transition-transform
              hover:scale-105
            "
          >
            <div className="aspect-video bg-gray-200" />
            <div className="p-4">
              <h3 className="text-xl font-bold text-collex-title">
                Objeto #0{item}
              </h3>
              <p className="text-sm text-collex-text mt-2">
                Descripción breve del objeto y su historia. Puede ser una pieza antigua, rara o personalizada.
              </p>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
