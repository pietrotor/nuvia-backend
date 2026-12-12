import { MessageKind } from '../entities/message.entity';
import { isPureGreeting, looksIncomplete } from './message-completeness';

describe('isPureGreeting', () => {
  it.each(['hola', 'Holi!', 'buenas tardes', 'buen día 🙂', 'hey'])(
    'accepts %s',
    (text) => {
      expect(isPureGreeting(text)).toBe(true);
    },
  );

  it('rejects a greeting that already carries a request', () => {
    expect(isPureGreeting('hola, quiero manicure')).toBe(false);
  });
});

describe('looksIncomplete', () => {
  it.each([
    ['hola', MessageKind.TEXT],
    ['una consulta', MessageKind.TEXT],
    ['quería preguntar', MessageKind.TEXT],
    ['tengo una duda', MessageKind.TEXT],
    ['disculpa', MessageKind.TEXT],
    ['ok', MessageKind.TEXT],
    ['mira:', MessageKind.TEXT],
    ['quiero…', MessageKind.TEXT],
    [null, MessageKind.IMAGE],
    ['', MessageKind.TEXT],
  ])('flags %s (%s) as incomplete', (text, kind) => {
    expect(looksIncomplete(text, kind)).toBe(true);
  });

  it.each([
    ['¿cuánto cuesta la limpieza facial?', MessageKind.TEXT],
    ['quiero manicure el viernes a las 4', MessageKind.TEXT],
    ['hola, quiero manicure', MessageKind.TEXT],
    ['Este es el comprobante', MessageKind.IMAGE],
  ])('treats %s as complete', (text, kind) => {
    expect(looksIncomplete(text, kind)).toBe(false);
  });
});
