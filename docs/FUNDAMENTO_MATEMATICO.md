# Fundamento Matemático (Cálculo de Varias Variables) y Cobertura RF-01 a RF-10

Este documento resume las ecuaciones implementadas en `backend/app/math_engine/` para su exposición en el **Video 2 (Diseño, Código e Implementación)** y la defensa académica del proyecto.

---

## 1. Superficie Topográfica del Terreno ($\mathbb{R}^2 \to \mathbb{R}$)
La elevación del terreno se modela como una función escalar de dos variables:

$$z = h(x, y)$$

donde $x$ representa la longitud geográfica, $y$ la latitud y $z$ la altitud en metros sobre el nivel del mar (m.s.n.m.). En `dem_processor.py` se discretiza sobre una malla regular $(N \times N)$ para generar la superficie 3D en `Plotly`.

---

## 2. Campo Escalar de Concentración e Interpolación Espacial
A partir de $n$ estaciones reales ubicadas en $(x_i, y_i)$ con medición $C_i$, se estima el campo continuo $C(x, y)$ en toda la región:

### A. Ponderación por Distancia Inversa (IDW)
$$C_{\text{IDW}}(x, y) = \frac{\sum_{i=1}^{n} w_i(x, y)\, C_i}{\sum_{i=1}^{n} w_i(x, y)}, \qquad w_i(x, y) = \frac{1}{\left(\sqrt{(x - x_i)^2 + (y - y_i)^2}\right)^p}$$

### B. Ordinary Kriging
Estima la concentración como una combinación lineal insesgada de varianza mínima utilizando el semivariograma espacial $\gamma(h)$ de los datos medidos:

$$C_{\text{Kriging}}(x, y) = \sum_{i=1}^{n} \lambda_i(x, y)\, C_i, \qquad \sum_{i=1}^{n} \lambda_i = 1$$

*Nota de diseño (RF-06):* En el visor 2D y 3D, los marcadores puntuales muestran las **mediciones reales** de las estaciones, mientras que la malla continua (`surfacecolor`) representa la **estimación interpolada**.

---

## 3. Gradiente, Puntos Críticos y Curvas de Nivel (RF-07)
* **Curvas de nivel:** Conjuntos $C(x, y) = k$ correspondientes a los umbrales normativos (Bueno, Moderado, Dañino, Crítico).
* **Vector Gradiente:** Indica la dirección de máximo crecimiento de la contaminación y su tasa de cambio espacial:
  $$\nabla C(x, y) = \left(\frac{\partial C}{\partial x}, \frac{\partial C}{\partial y}\right), \qquad \|\nabla C\| = \sqrt{\left(\frac{\partial C}{\partial x}\right)^2 + \left(\frac{\partial C}{\partial y}\right)^2}$$
* **Extremos en región cerrada $D$:** Localización del máximo absoluto $\max_{(x,y)\in D} C(x, y)$ para alertar el punto crítico principal.

---

## 4. Integral Doble: Concentración Promedio Zonal
Para obtener el promedio espacial real sobre la región de estudio $D$ (sin sesgo por concentración de estaciones en una sola zona), se evalúa numéricamente mediante regla del trapecio 2D:

$$\bar{C}_D = \frac{1}{\text{Área}(D)} \iint_D C(x, y)\, dA$$

---

## 5. Campo Vectorial del Viento (RF-05)
La rapidez $v$ y dirección meteorológica $\theta$ (grados desde el Norte) se transforman en un campo vectorial cartesiano $\vec{V}(x, y) = (u, v_y)$ hacia donde se desplaza la pluma contaminante:

$$u = -v \sin(\theta), \qquad v_y = -v \cos(\theta)$$
