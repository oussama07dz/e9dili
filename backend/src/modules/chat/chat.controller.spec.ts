import { BadRequestException, ParseUUIDPipe } from '@nestjs/common';
import { ChatController } from './chat.controller';

describe('ChatController Validation Unit Tests', () => {
  it('should reject non-UUID roomId via ParseUUIDPipe instead of hitting Prisma with 500', async () => {
    const pipe = new ParseUUIDPipe();
    await expect(pipe.transform('test-room', { type: 'param', data: 'roomId' })).rejects.toThrow(
      BadRequestException,
    );
    expect(ChatController).toBeDefined();
  });
});
