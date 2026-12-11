# Consulta de Chunky desde otro servidor

El backend autorizado puede llamar a `GET /api/v1/chunky/loan` por HTTPS con
`Authorization: Bearer <token>`. Configura `CHUNKY_LOAN_READ_TOKEN` con el
mismo secreto aleatorio de al menos 32 caracteres en ambos servidores.
El endpoint devuelve exclusivamente la responsabilidad de Chunky, con fecha de
corte de Panamá e importes en centavos USD. Incluye condiciones, capital y
cargos pendientes, cobros recibidos, abonos bancarios atribuidos y reembolsos
por quincena. Los últimos movimientos valen `null` si faltan registros.
Responde 401 ante credenciales incorrectas y 503 si falta configuración o
falla la consulta. El consumidor debe autenticar al usuario del panel
administrativo y conservar el secreto exclusivamente en el servidor.

La propiedad adicional `lifetime` resume el préstamo desde su desembolso.
`originDate` y `originalPrincipal` corresponden al préstamo original.
`consolidation.date` y `consolidation.openingPrincipal` identifican el hito y
su saldo de apertura. `historicalPayments` contiene filas mensuales
`{ period, amount }` en orden ascendente, incluido un mes con cero registrado.
`paidBeforeConsolidation` suma esos importes. `paidSinceConsolidation` suma
la parte de Chunky en los abonos efectivos al banco. `totalPaid` acumula
ambos tramos, en centavos USD. Los reembolsos y el saldo de apertura se
muestran por separado. El desglose histórico entre capital y cargos se desconoce.
