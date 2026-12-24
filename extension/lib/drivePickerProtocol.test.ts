import { describe, expect, it } from 'vitest';
import { PICKER_ORIGIN, PICKER_PATH, validPickerIds, validPickerSender, type PickerSession } from './drivePickerProtocol';

describe('Google Picker handoff',()=>{
  const session:PickerSession={id:'operation',remaining:100,target:'panel',windowId:42,state:'picking'};
  it('accepts only the expected origin, path, window and operation',()=>{
    const url=PICKER_ORIGIN+PICKER_PATH;
    expect(validPickerSender(url,42,session,'operation')).toBe(true);
    expect(validPickerSender('https://www.getzipdrop.com.evil.test'+PICKER_PATH,42,session,'operation')).toBe(false);
    expect(validPickerSender(PICKER_ORIGIN+'/about',42,session,'operation')).toBe(false);
    expect(validPickerSender(url,43,session,'operation')).toBe(false);
    expect(validPickerSender(url,42,session,'stale')).toBe(false);
    expect(validPickerSender(url,42,undefined,'operation')).toBe(false);
  });
  it('rejects empty, duplicate and malformed Drive IDs',()=>{
    expect(validPickerIds(['file_id_123','file_id_456'])).toBe(true);
    expect(validPickerIds([])).toBe(false);
    expect(validPickerIds(['file_id_123','file_id_123'])).toBe(false);
    expect(validPickerIds(['../file'])).toBe(false);
    expect(validPickerIds([123])).toBe(false);
  });
});
