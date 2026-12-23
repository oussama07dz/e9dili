import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { SubmitKycDto } from './submit-kyc.dto';

async function validateDto(payload: Record<string, unknown>) {
  const dto = plainToInstance(SubmitKycDto, payload);
  return validate(dto);
}

const basePayload = {
  idCardFrontUrl: '/api/v1/uploads/documents/user-1/front.jpg',
  idCardBackUrl: '/api/v1/uploads/documents/user-1/back.jpg',
};

describe('SubmitKycDto', () => {
  it('accepts a valid 18-digit NIN', async () => {
    const errors = await validateDto({ ...basePayload, ninNumber: '107050012345678901' });
    expect(errors).toHaveLength(0);
  });

  it('trims surrounding whitespace on a valid 18-digit NIN', async () => {
    const errors = await validateDto({ ...basePayload, ninNumber: '  107050012345678901  ' });
    expect(errors).toHaveLength(0);
  });

  it('rejects a 12-digit NIN', async () => {
    const errors = await validateDto({ ...basePayload, ninNumber: '123412341234' });
    expect(errors.some((e) => e.property === 'ninNumber')).toBe(true);
  });

  it('rejects a 19-digit NIN', async () => {
    const errors = await validateDto({ ...basePayload, ninNumber: '1070500123456789012' });
    expect(errors.some((e) => e.property === 'ninNumber')).toBe(true);
  });

  it('rejects non-numeric NIN values', async () => {
    const errors = await validateDto({ ...basePayload, ninNumber: 'hfkeixndkcndj' });
    expect(errors.some((e) => e.property === 'ninNumber')).toBe(true);
  });
});
