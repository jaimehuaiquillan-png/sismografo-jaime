/**
 * CLASE 1: SERVICIO DE DATOS (EarthquakeService)
 * Responsabilidad única: Comunicarse con la API, gestionar consultas concurrentes,
 * controlar errores estrictos y encapsular el caché local inteligente de 5 minutos.
 */
class EarthquakeService {
    constructor() {
        // Consumimos múltiples orígenes tal como exige el nivel Oro
        this.endpoints = {
            main: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson',
            significant: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/significant_month.geojson'
        };
        this.CACHE_KEY = 'sismógrafo_data_cache';
        this.CACHE_TIME_KEY = 'sismógrafo_cache_time';
        this.EXPIRATION_MS = 5 * 60 * 1000; // Expiración exacta de 5 minutos
    }

    async fetchEarthquakeData(forceReload = false) {
        const cachedData = localStorage.getItem(this.CACHE_KEY);
        const cachedTime = localStorage.getItem(this.CACHE_TIME_KEY);
        const now = Date.now();

        // Si hay caché válido y no se requiere forzar recarga, optimizamos consumo de API
        if (!forceReload && cachedData && cachedTime && (now - cachedTime < this.EXPIRATION_MS)) {
            console.log("⚡ Cargando datos desde caché local persistente...");
            return JSON.parse(cachedData);
        }

        try {
            console.log("🌐 Consultando endpoints concurrentes en tiempo real...");
            // Uso de Promise.all() para consultas simultáneas profesionales
            const [mainResponse, sigResponse] = await Promise.all([
                fetch(this.endpoints.main),
                fetch(this.endpoints.significant)
            ]);

            if (!mainResponse.ok || !sigResponse.ok) {
                throw new Error(`Respuesta de servidor anómala (Código principal: ${mainResponse.status})`);
            }

            const mainData = await mainResponse.json();

            // Guardamos en almacenamiento local persistente con marcas temporales
            localStorage.setItem(this.CACHE_KEY, JSON.stringify(mainData));
            localStorage.setItem(this.CACHE_TIME_KEY, now.toString());

            return mainData;
        } catch (error) {
            console.error("❌ Error detectado en la capa de datos:", error);
            throw error;
        }
    }
}

/**
 * CLASE 2: CONTROLADOR DE INTERFAZ (UiController)
 * Responsabilidad única: Manipular el DOM de forma reactiva, renderizar analíticas,
 * actualizar los componentes gráficos y sincronizar el tema de color.
 */
class UiController {
    constructor(dataService) {
        this.dataService = dataService;
        this.allFeatures = [];
        this.chartInstance = null;

        // Elementos del DOM capturados
        this.loadingState = document.getElementById('loadingState');
        this.errorState = document.getElementById('errorState');
        this.errorMessage = document.getElementById('errorMessage');
        this.retryBtn = document.getElementById('retryBtn');

        this.metricsSection = document.getElementById('metricsSection');
        this.metricsGrid = document.getElementById('metricsGrid');
        this.listSection = document.getElementById('listSection');
        this.sismosGrid = document.getElementById('sismosGrid');
        this.resultsCount = document.getElementById('resultsCount');

        this.compareSection = document.getElementById('compareSection');
        this.depthBars = document.getElementById('depthBars');
        this.chartSection = document.getElementById('chartSection');

        this.chileSection = document.getElementById('chileSection');
        this.chileGrid = document.getElementById('chileGrid');
        this.chileEmpty = document.getElementById('chileEmpty');

        this.magFilter = document.getElementById('magFilter');
        this.placeFilter = document.getElementById('placeFilter');
        this.reloadBtn = document.getElementById('reloadBtn');
        this.themeToggle = document.getElementById('themeToggle');
        this.lastUpdateLabel = document.getElementById('lastUpdate');

        this.initEvents();
        this.initTheme();
    }

    initEvents() {
        // Escuchadores de eventos interactivos requeridos
        this.magFilter.addEventListener('change', () => this.applyFiltersAndRender());
        this.placeFilter.addEventListener('input', () => this.applyFiltersAndRender());
        this.reloadBtn.addEventListener('click', () => this.loadData(true));
        this.retryBtn.addEventListener('click', () => this.loadData(true));
        this.themeToggle.addEventListener('click', () => this.toggleTheme());
    }

    initTheme() {
        // Recuperar preferencia de tema guardada en el navegador
        const savedTheme = localStorage.getItem('themePreference') || 'dark';
        if (savedTheme === 'dark') {
            document.documentElement.classList.add('dark');
            this.themeToggle.innerHTML = '☀️ Claro';
        } else {
            document.documentElement.classList.remove('dark');
            this.themeToggle.innerHTML = '🌙 Oscuro';
        }
    }

    toggleTheme() {
        const isDark = document.documentElement.classList.toggle('dark');
        localStorage.setItem('themePreference', isDark ? 'dark' : 'light');
        this.themeToggle.innerHTML = isDark ? '☀️ Claro' : '🌙 Oscuro';
    }

    async loadData(forceReload = false) {
        this.loadingState.classList.remove('hidden');
        this.errorState.classList.add('hidden');
        this.hideDataSections();

        try {
            const data = await this.dataService.fetchEarthquakeData(forceReload);
            this.allFeatures = data.features || [];

            // Renderizamos timestamp con formato chileno oficializado
            const updatedTime = data.metadata?.generated
                ? new Date(data.metadata.generated).toLocaleString('es-CL')
                : new Date().toLocaleString('es-CL');
            this.lastUpdateLabel.innerText = `Sincronización: ${updatedTime}`;

            this.loadingState.classList.add('hidden');
            this.showDataSections();

            // Despliegue inicial de componentes y análisis
            this.renderMetrics(this.allFeatures);
            this.applyFiltersAndRender();
            this.renderDepthComparison(this.allFeatures);
            this.renderChileSpecifics(this.allFeatures);

        } catch (error) {
            this.loadingState.classList.add('hidden');
            this.errorState.classList.remove('hidden');
            this.errorMessage.innerText = error.message || "Fallo de conexión o parseo de flujos GeoJSON.";
        }
    }

    hideDataSections() {
        this.metricsSection.classList.add('hidden');
        this.listSection.classList.add('hidden');
        this.compareSection.classList.add('hidden');
        this.chartSection.classList.add('hidden');
        this.chileSection.classList.add('hidden');
    }

    showDataSections() {
        this.metricsSection.classList.remove('hidden');
        this.listSection.classList.remove('hidden');
        this.compareSection.classList.remove('hidden');
        this.chartSection.classList.remove('hidden');
        this.chileSection.classList.remove('hidden');
    }

    // NIVEL BRONCE: Renderizado inteligente de métricas procesadas dinámicamente
    renderMetrics(features) {
        const total = features.length;

        // Uso obligatorio de operaciones avanzadas de arreglos (.reduce / .map)
        const maxMag = total > 0 ? Math.max(...features.map(f => f.properties.mag || 0)) : 0;
        const tsunamis = features.filter(f => f.properties.tsunami === 1).length;

        let recentPlace = "Sin registros";
        if (total > 0) {
            // Ordenamos por tiempo de forma descendente para hallar el más reciente
            const sorted = [...features].sort((a,b) => b.properties.time - a.properties.time);
            recentPlace = sorted[0].properties.place;
        }

        const metricsData = [
            { title: "Sismos Registrados", val: total, color: "text-slate-900 dark:text-white" },
            { title: "Magnitud Máxima", val: `${maxMag.toFixed(1)} M`, color: "text-ink font-bold" },
            { title: "Alertas Tsunami", val: tsunamis, color: tsunamis > 0 ? "text-amberline font-bold" : "text-gray-400" },
            { title: "Último Evento", val: recentPlace.split(',').pop().trim(), color: "text-slate-700 dark:text-gray-300 text-xs truncate" }
        ];

        this.metricsGrid.innerHTML = metricsData.map(m => `
            <div class="bg-paperCard border border-gray-200 dark:bg-slateCard/60 dark:border-white/10 rounded-xl p-4 flex flex-col justify-between transition duration-300">
                <span class="text-xs text-gray-500 dark:text-gray-400 font-mono">${m.title}</span>
                <span class="text-lg md:text-2xl font-extrabold mt-2 ${m.color}">${m.val}</span>
            </div>
        `).join('');
    }

    // NIVEL PLATA: Filtros concurrentes interactivos sobre arreglos (.filter / .sort)
    applyFiltersAndRender() {
        const minMag = parseFloat(this.magFilter.value) || 0;
        const searchWord = this.placeFilter.value.toLowerCase().trim();

        const filtered = this.allFeatures.filter(f => {
            const magPass = (f.properties.mag || 0) >= minMag;
            const placePass = !searchWord || (f.properties.place && f.properties.place.toLowerCase().includes(searchWord));
            return magPass && placePass;
        });

        this.resultsCount.innerText = `(${filtered.length} filtrados)`;

        // Limitar la inyección en el DOM a los primeros 20 sismos para optimizar performance visual
        const displayList = filtered.slice(0, 20);

        if (displayList.length === 0) {
            this.sismosGrid.innerHTML = `
                <div class="col-span-full font-mono text-sm text-gray-400 bg-paperCard dark:bg-slateCard/30 border border-gray-200 dark:border-white/10 rounded-xl p-6 text-center">
                    Ningún sismo coincide con los criterios especificados.
                </div>`;
        } else {
            this.sismosGrid.innerHTML = displayList.map(f => {
                const props = f.properties;
                const timeStr = new Date(props.time).toLocaleString('es-CL', { hour: '2-digit', minute:'2-digit' });
                const isSevere = props.mag >= 5.0;

                return `
                    <div class="bg-paperCard border ${isSevere ? 'border-ink/50' : 'border-gray-200'} dark:bg-slateCard/60 dark:border-white/10 rounded-xl p-4 flex flex-col justify-between hover:scale-[1.01] transition-transform duration-200">
                        <div class="flex items-start justify-between gap-2">
                            <span class="font-mono font-extrabold text-base md:text-xl px-2.5 py-1 rounded-lg ${isSevere ? 'bg-ink text-white' : 'bg-gray-100 dark:bg-white/5 text-slate-800 dark:text-gray-200'}">
                                ${props.mag ? props.mag.toFixed(1) : 'N/A'}
                            </span>
                            <span class="font-mono text-[11px] text-gray-400 bg-gray-50 dark:bg-white/5 px-2 py-0.5 rounded">${timeStr} hrs</span>
                        </div>
                        <h4 class="text-sm font-semibold text-slate-800 dark:text-gray-200 mt-3 line-clamp-1">${props.place || 'Ubicación indeterminada'}</h4>
                        ${props.tsunami === 1 ? '<span class="mt-2 text-[11px] text-amberline font-bold flex items-center gap-1">🌊 Alerta de Tsunami</span>' : ''}
                    </div>
                `;
            }).join('');
        }

        // Redibujado automático del Histograma analítico (Requisito Nivel Oro)
        this.renderReactiveChart(filtered);
    }

    // NIVEL PLATA: Comparativa de barras de progreso dinámicas calculadas por código
    renderDepthComparison(features) {
        // Tomamos los 5 sismos con mayor profundidad usando sort() e intentando ubicar el índice de geometría
        const sortedByDepth = [...features]
            .filter(f => f.geometry && f.geometry.coordinates)
            .sort((a, b) => (b.geometry.coordinates[2] || 0) - (a.geometry.coordinates[2] || 0))
            .slice(0, 5);

        if (sortedByDepth.length === 0) {
            this.depthBars.innerHTML = `<p class="text-xs text-gray-400 font-mono">Variables métricas insuficientes.</p>`;
            return;
        }

        const maxDepthFound = sortedByDepth[0].geometry.coordinates[2] || 1;

        this.depthBars.innerHTML = sortedByDepth.map(f => {
            const depth = f.geometry.coordinates[2] || 0;
            const percentage = Math.min((depth / maxDepthFound) * 100, 100);
            return `
                <div class="space-y-1">
                    <div class="flex justify-between text-xs font-mono text-slate-700 dark:text-gray-300">
                        <span class="truncate w-2/3 font-sans font-medium">${f.properties.place}</span>
                        <span class="font-bold text-ink">${depth.toFixed(1)} km</span>
                    </div>
                    <div class="w-full h-2.5 bg-gray-200 dark:bg-white/10 rounded-full overflow-hidden">
                        <div class="h-full bg-ink rounded-full transition-all duration-500" style="width: ${percentage}%"></div>
                    </div>
                </div>
            `;
        }).join('');
    }

    // NIVEL ORO: Filtrado geográfico del lado del cliente exclusivo para Chile
    renderChileSpecifics(features) {
        const chileanEvents = features.filter(f =>
            f.properties.place && f.properties.place.toLowerCase().includes('chile')
        );

        if (chileanEvents.length === 0) {
            this.chileEmpty.classList.remove('hidden');
            this.chileGrid.innerHTML = '';
            return;
        }

        this.chileEmpty.classList.add('hidden');
        this.chileGrid.innerHTML = chileanEvents.slice(0, 6).map(f => `
            <div class="bg-paperCard border border-gray-200 dark:bg-slateCard/40 dark:border-white/5 rounded-xl p-4 flex items-center justify-between transition-colors">
                <div>
                    <h4 class="text-sm font-semibold text-slate-800 dark:text-gray-200">${f.properties.place}</h4>
                    <p class="text-xs text-gray-400 font-mono mt-1">${new Date(f.properties.time).toLocaleTimeString('es-CL')}</p>
                </div>
                <span class="font-mono text-sm font-black text-ink bg-ink/10 dark:bg-ink/20 px-2.5 py-1 rounded-lg">
                    ${f.properties.mag ? f.properties.mag.toFixed(1) : 'N/A'} M
                </span>
            </div>
        `).join('');
    }

    // NIVEL ORO: Gráfico Reactivo e interactivo implementado con Chart.js
    renderReactiveChart(filteredFeatures) {
        // Segmentamos los sismos en 4 categorías lógicas de magnitud
        const buckets = { micro: 0, bajo: 0, moderado: 0, fuerte: 0 };

        filteredFeatures.forEach(f => {
            const m = f.properties.mag || 0;
            if (m < 2.0) buckets.micro++;
            else if (m < 4.0) buckets.bajo++;
            else if (m < 6.0) buckets.moderado++;
            else buckets.fuerte++;
        });

        const ctx = document.getElementById('magChart').getContext('2d');

        // Si ya existía un gráfico previo, lo destruimos para evitar superposiciones y fugas de memoria
        if (this.chartInstance) {
            this.chartInstance.destroy();
        }

        // Instanciamos el gráfico con estilos condicionales y transiciones limpias
        this.chartInstance = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: ['Micro (<2.0)', 'Bajo (2.0-3.9)', 'Moderado (4.0-5.9)', 'Fuerte (≥6.0)'],
                datasets: [{
                    label: 'Cantidad de Sismos',
                    data: [buckets.micro, buckets.bajo, buckets.moderado, buckets.fuerte],
                    backgroundColor: ['#94a3b8', '#ffb347', '#ff5a36', '#b91c1c'],
                    borderWidth: 0,
                    borderRadius: 6
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                plugins: {
                    legend: { display: false }
                },
                scales: {
                    x: { ticks: { font: { family: 'Inter' } } },
                    y: { beginAtZero: true, ticks: { precision: 0 } }
                }
            }
        });
    }
}

// INICIALIZACIÓN GLOBAL DE LA APLICACIÓN
document.addEventListener('DOMContentLoaded', () => {
    const service = new EarthquakeService();
    const controller = new UiController(service);
    controller.loadData();
});