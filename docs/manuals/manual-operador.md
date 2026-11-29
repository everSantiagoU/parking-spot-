# Manual del operador — Parking Spot

Este manual describe el trabajo diario del operador del parqueadero: registrar ingresos, generar y cobrar el valor del día, consultar pases y validar salidas.

## 1. Conceptos básicos

| Concepto | Qué significa |
| --- | --- |
| Placa de carro | Tres letras y tres números, por ejemplo `ABC123` |
| Placa de moto | Tres letras, dos números y una letra, por ejemplo `ABC12D` |
| Día operativo | Va de las 06:00 a las 05:59 del día siguiente (hora de Colombia). Cada placa tiene como máximo un cobro por día operativo |
| Cobro | Valor a pagar por la placa en el día operativo. Puede estar `PENDIENTE`, `PAGADO`, `VENCIDO` o `ANULADO` |
| Pase vigente | Se obtiene al pagar. Permite volver a entrar sin un cobro nuevo hasta las 06:00 del día siguiente |
| Barrera simulada | El MVP no tiene barrera física: la pantalla indica si la barrera se abre o se mantiene cerrada |

## 2. Iniciar y cerrar sesión

1. Abra http://localhost:5173/login.
2. Escriba su usuario y contraseña y pulse **Iniciar sesión**.
3. El sistema lo lleva al **Panel de operador**.
4. Para salir, pulse **Cerrar sesión** en la barra superior.

Si intenta abrir una pantalla de administración, el sistema muestra **Acceso denegado** y un enlace para volver a su panel.

## 3. Panel de operador

El panel muestra una tarjeta por cada tarea:

| Tarjeta | Para qué sirve |
| --- | --- |
| Carril de entrada | Registrar el ingreso de un vehículo |
| Cobro del día | Generar o consultar el cobro de hoy de una placa |
| Caja | Registrar el pago en efectivo |
| Consultar pase | Revisar si una placa puede reingresar sin pagar |
| Carril de salida | Validar el cobro y abrir o mantener cerrada la barrera |
| Clasificar placa | Saber si una placa es de carro o de moto |
| Eventos y cobros | Consultar el historial con filtros |

## 4. Registrar un ingreso (Carril de entrada)

1. Entre a **Carril de entrada**.
2. Escriba la placa, o pulse **Activar cámara** para leerla con la webcam:
   - Enfoque la placa. El sistema muestra **Placa candidata …**.
   - Revise que la lectura sea correcta y corríjala en el campo si es necesario.
3. Pulse **Registrar ingreso**.
4. Resultado:
   - **Ingreso autorizado.**: el vehículo puede entrar. Use **Ir a Cobro del día** para continuar.
   - **No hay cupo disponible para este tipo de vehículo.**: la sede está llena para carros o motos y la barrera no se abre.
   - **La placa ya tiene un ingreso activo en esta sede.**: el vehículo ya figura adentro.

## 5. Generar el cobro del día

1. Entre a **Cobro del día** y escriba la placa.
2. Pulse **Generar cobro**. El sistema calcula el valor según el tipo de vehículo y la franja (diurna o nocturna) y muestra la placa, el día operativo, el valor y el estado.
3. Mensajes posibles:
   - **Cobro generado para el día operativo.**
   - **La placa ya tiene cobro en este día operativo. No se generó otro.**: no se duplica el cobro.
   - **Vehículo sin obligación de pago: la tarifa es $0.**: aplica a las motos cuando su tarifa es cero.
4. Con **Consultar cobro de hoy** puede ver el cobro existente sin generar uno nuevo.

## 6. Registrar el pago (Caja)

1. Entre a **Caja**, escriba la placa y pulse **Buscar**.
2. Revise el importe y el estado (`PENDIENTE`).
3. Reciba el efectivo y pulse **Registrar pago en efectivo de $…**.
4. El sistema muestra **Pago registrado.** y la hora hasta la que el pase está vigente.

Si se pulsa dos veces o se repite el pago, aparece **Este pago ya estaba registrado.** y no se cobra de nuevo.

## 7. Consultar un pase

1. Entre a **Consultar pase** y escriba la placa.
2. El estado puede ser:
   - **Vigente**: *Puede reingresar sin un cobro adicional.*
   - **Vencido**: *El reingreso genera un cobro nuevo.*
   - **De otra sede**: el pase no sirve en esta sede.

## 8. Validar una salida (Carril de salida)

1. Entre a **Carril de salida**, escriba la placa y pulse **Solicitar salida**.
2. El sistema revisa el ingreso activo y el cobro del día operativo:

| Mensaje | Barrera |
| --- | --- |
| El cobro del día operativo está pagado. | Abierta |
| El ingreso tiene una exención registrada para este día operativo. | Abierta |
| Falta el pago del cobro del día operativo. | Cerrada: envíe al conductor a la Caja |
| El cobro del día operativo figura como vencido o anulado. | Cerrada |
| No se encontró un cobro del día ni una exención comprobada. | Cerrada: genere el cobro |
| La placa no tiene un ingreso activo en esta sede. | Cerrada |

Cuando la salida se autoriza, el sistema libera el cupo y actualiza la ocupación que se ve en la pantalla.

## 9. Consultar eventos y cobros

1. Entre a **Eventos y cobros**.
2. Elija la pestaña **Eventos** (ingresos, validaciones y salidas) o **Cobros**.
3. Filtre por **Placa**, **Desde**, **Hasta** y **Tipo** o **Estado**, y pulse **Consultar**.
4. Use **Anterior** y **Siguiente** para moverse entre páginas.

## 10. Flujo completo de un vehículo

1. Carril de entrada → **Registrar ingreso**.
2. Cobro del día → **Generar cobro**.
3. Caja → registrar el pago.
4. Carril de salida → **Solicitar salida** → barrera abierta.

Si el vehículo vuelve a entrar el mismo día operativo con pase vigente, no se genera otro cobro.
