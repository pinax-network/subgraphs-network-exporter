import { test, expect } from 'bun:test';
import { parseOperators, renderGas } from '../src/gas';
const ix = '0x3717cef8020bddee7a18f4efb2bfa88fefdcb1bc', op = '0xe75584d47ff3f6f67f91d550a8eae8484a7d2fd6';
const ix2 = '0xedca8740873152ff30a2696add66d1ab41882beb', op2 = '0x3bd3c718f50accc08456e4f102dc88c897a81ffd';

test('parseOperators: indexer=operator pairs, lowercased, blanks ignored', () => {
  expect(parseOperators(` ${ix.toUpperCase().replace('0X', '0x')}=${op} , ${ix2}=${op2},`)).toEqual([
    { indexer: ix, operator: op }, { indexer: ix2, operator: op2 }]);
  expect(parseOperators('')).toEqual([]);
});

test('parseOperators: malformed or duplicate entries fail loudly', () => {
  expect(() => parseOperators(op)).toThrow();
  expect(() => parseOperators(`${ix}=0x1234`)).toThrow();
  expect(() => parseOperators(`${ix}=${op}=${op2}`)).toThrow();
  expect(() => parseOperators(`${ix}=${op},${ix2}=${op}`)).toThrow();
});

test('renderGas: wei -> ETH gauge labelled by indexer, name and operator', () => {
  const text = renderGas([{ indexer: ix, operator: op, indexerName: 'pinax2.eth', wei: 38408596447976000n }]);
  expect(text).toContain('# TYPE indexer_operator_balance_eth gauge');
  expect(text).toContain(`indexer_operator_balance_eth{indexer="${ix}",indexer_name="pinax2.eth",operator="${op}"} 0.038408596`);
  expect(renderGas([{ indexer: ix, operator: op, indexerName: '', wei: 0n }])).toContain('} 0.000000000');
});
