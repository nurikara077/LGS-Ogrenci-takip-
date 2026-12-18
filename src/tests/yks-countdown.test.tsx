import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe,expect,it} from 'vitest';
import {getYksCountdown,YKS_2027} from '../utils/yksCalendar';
import {YksCountdown} from '../components/common/YksCountdown';
describe('official 2027 YKS calendar',()=>{
 it('counts days to TYT and subsequently AYT/YDT without negative results',()=>{
  expect(YKS_2027.tyt).toBe('2027-06-19');
  expect(YKS_2027.ayt).toBe('2027-06-20');
  expect(getYksCountdown('2027-06-18')).toMatchObject({session:'TYT',remaining:1});
  expect(getYksCountdown('2027-06-19')).toMatchObject({session:'TYT',remaining:0,label:'TYT bugün'});
  expect(getYksCountdown('2027-06-20')).toMatchObject({session:'AYT / YDT',remaining:0,label:'AYT / YDT bugün'});
  expect(getYksCountdown('2027-06-21')).toMatchObject({remaining:0,label:'YKS tarihi geçti'});
 });
 it('shows actual dates with accessible wording and rejects malformed input',()=>{
  expect(getYksCountdown('2027-02-30').remaining).toBeNull();
  const html=renderToStaticMarkup(<YksCountdown today="2027-06-18"/>);
  expect(html).toContain('YKS geri sayımı');expect(html).toContain('19 Haziran 2027');expect(html).toContain('20 Haziran 2027');
 });
});
