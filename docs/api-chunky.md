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
