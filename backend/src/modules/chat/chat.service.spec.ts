import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { KycStatus, QuoteStatus, RequestStatus } from '@prisma/client';
import { ChatService, ANONYMOUS_CLIENT_NAME } from './chat.service';

describe('ChatService Privacy, First-Message, Media & Declined-Lock Unit Tests', () => {
  let service: ChatService;
  let prisma: any;
  let matchingService: any;

  const baseRoom = (overrides: {
    quoteStatus?: QuoteStatus | null;
    requestStatus?: RequestStatus;
    messagesCount?: number;
    lastMessage?: any;
  } = {}) => {
    const quoteStatus = overrides.quoteStatus === undefined ? QuoteStatus.PENDING : overrides.quoteStatus;
    const requestStatus = overrides.requestStatus ?? RequestStatus.OPEN;
    const messagesCount = overrides.messagesCount ?? 1;

    return {
      id: 'room-1',
      requestId: 'req-1',
      proId: 'pro-profile-1',
      createdAt: new Date('2026-12-23T10:00:00Z'),
      request: {
        id: 'req-1',
        customerId: 'cust-user-1',
        urgency: 'EMERGENCY',
        status: requestStatus,
        addressNotes: 'Rue de la Poste, Biskra',
        maxQuotesAllowed: 4,
        quotesReceivedCount: quoteStatus ? 1 : 0,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        service: { slug: 'reparation-climatiseur', nameFr: 'Climatisation', nameAr: 'تبريد' },
        commune: { nameFr: 'Biskra', nameAr: 'بسكرة' },
        customer: {
          id: 'cust-user-1',
          fullName: 'Amine Benali',
          avatarUrl: 'https://example.com/cust.jpg',
          phoneNumber: '+213661000001',
        },
        quotes: quoteStatus
          ? [
              {
                id: 'quote-1',
                proId: 'pro-profile-1',
                status: quoteStatus,
                estimatedPriceMinDzd: 2500,
                estimatedPriceMaxDzd: 3000,
                message: 'Disponible aujourd’hui',
                createdAt: new Date('2026-12-23T10:05:00Z'),
              },
            ]
          : [],
      },
      pro: {
        id: 'pro-profile-1',
        userId: 'pro-user-1',
        businessName: 'Clim Express',
        ratingAvg: 4.8,
        user: {
          id: 'pro-user-1',
          fullName: 'Khaled Pro',
          avatarUrl: 'https://example.com/pro.jpg',
          phoneNumber: '+213550111111',
        },
      },
      messages: overrides.lastMessage ? [overrides.lastMessage] : [],
      _count: { messages: messagesCount },
    };
  };

  beforeEach(() => {
    prisma = {
      proProfile: { findUnique: jest.fn() },
      serviceRequest: { findUnique: jest.fn() },
      chatRoom: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        upsert: jest.fn(),
      },
      chatMessage: {
        findMany: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        groupBy: jest.fn().mockResolvedValue([]),
        updateMany: jest.fn(),
      },
    };
    matchingService = {
      isProEligibleForRequest: jest.fn().mockResolvedValue(true),
    };
    service = new ChatService(prisma, matchingService);
  });

  it('masks partner phone, customer name, and customer avatar before acceptance', async () => {
    const room = baseRoom({
      quoteStatus: QuoteStatus.PENDING,
      messagesCount: 2,
      lastMessage: {
        id: 'm-1',
        senderId: 'cust-user-1',
        content: 'Bonjour',
        sender: {
          id: 'cust-user-1',
          fullName: 'Amine Benali',
          avatarUrl: 'https://example.com/cust.jpg',
          role: 'CUSTOMER',
        },
        createdAt: new Date('2026-12-23T10:10:00Z'),
      },
    });

    // Pro view
    prisma.proProfile.findUnique.mockResolvedValue({ id: 'pro-profile-1' });
    prisma.chatRoom.findMany
      .mockResolvedValueOnce([]) // as customer
      .mockResolvedValueOnce([room]); // as pro

    const proRooms = await service.getUserRooms('pro-user-1');
    expect(proRooms).toHaveLength(1);
    expect(proRooms[0].isContactUnlocked).toBe(false);
    expect(proRooms[0].partner.name).toBe(ANONYMOUS_CLIENT_NAME);
    expect(proRooms[0].partner.avatarUrl).toBeNull();
    expect(proRooms[0].partner.phoneNumber).toBeNull();
    expect(proRooms[0].lastMessage.sender.fullName).toBe(ANONYMOUS_CLIENT_NAME);
    expect(proRooms[0].lastMessage.sender.avatarUrl).toBeNull();

    // Customer view
    prisma.proProfile.findUnique.mockResolvedValue(null);
    prisma.chatRoom.findMany.mockResolvedValueOnce([room]);

    const custRooms = await service.getUserRooms('cust-user-1');
    expect(custRooms).toHaveLength(1);
    expect(custRooms[0].isContactUnlocked).toBe(false);
    expect(custRooms[0].partner.name).toBe('Clim Express');
    expect(custRooms[0].partner.phoneNumber).toBeNull();
  });

  it('unlocks mutual contact details once quote is ACCEPTED', async () => {
    const room = baseRoom({ quoteStatus: QuoteStatus.ACCEPTED, messagesCount: 2 });
    prisma.proProfile.findUnique.mockResolvedValue({ id: 'pro-profile-1' });
    prisma.chatRoom.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([room]);

    const proRooms = await service.getUserRooms('pro-user-1');
    expect(proRooms[0].isContactUnlocked).toBe(true);
    expect(proRooms[0].partner.name).toBe('Amine Benali');
    expect(proRooms[0].partner.phoneNumber).toBe('+213661000001');
  });

  it('hides empty 0-message pre-offer rooms from the customer inbox', async () => {
    const emptyRoom = baseRoom({ quoteStatus: null, messagesCount: 0 });
    prisma.proProfile.findUnique.mockResolvedValue(null);
    prisma.chatRoom.findMany.mockResolvedValueOnce([emptyRoom]);

    const custRooms = await service.getUserRooms('cust-user-1');
    expect(custRooms).toHaveLength(0);
  });

  it('enforces the artisan-first-message rule on 0-message rooms', async () => {
    prisma.chatRoom.findUnique.mockResolvedValue({
      id: 'room-1',
      proId: 'pro-profile-1',
      request: { customerId: 'cust-user-1', status: RequestStatus.OPEN, quotes: [] },
      pro: { id: 'pro-profile-1', userId: 'pro-user-1' },
    });
    prisma.chatMessage.count.mockResolvedValue(0);

    await expect(
      service.saveMessage('cust-user-1', { roomId: 'room-1', content: 'Hi first' }),
    ).rejects.toThrow(ForbiddenException);

    // Artisan CAN send message #1
    prisma.chatMessage.create.mockResolvedValue({
      id: 'm-first',
      roomId: 'room-1',
      senderId: 'pro-user-1',
      content: 'Salam, je suis disponible',
      sender: { id: 'pro-user-1', fullName: 'Khaled Pro', avatarUrl: null, role: 'PRO' },
      createdAt: new Date(),
    });
    const sent = await service.saveMessage('pro-user-1', {
      roomId: 'room-1',
      content: 'Salam, je suis disponible',
    });
    expect(sent.id).toBe('m-first');
  });

  it('blocks the artisan permanently once the customer declines the offer', async () => {
    prisma.chatRoom.findUnique.mockResolvedValue({
      id: 'room-1',
      proId: 'pro-profile-1',
      request: { customerId: 'cust-user-1', status: RequestStatus.OPEN, quotes: [{ id: 'q-1', proId: 'pro-profile-1', status: QuoteStatus.DECLINED }] },
      pro: { id: 'pro-profile-1', userId: 'pro-user-1' },
    });

    await expect(
      service.saveMessage('pro-user-1', { roomId: 'room-1', content: 'Please reconsider' }),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.saveMessage('pro-user-1', {
        roomId: 'room-1',
        attachmentUrl: '/uploads/audio/note.webm',
        attachmentType: 'VOICE_NOTE',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('allows valid image & voice attachments and rejects data URIs or private docs', async () => {
    prisma.chatRoom.findUnique.mockResolvedValue({
      id: 'room-1',
      proId: 'pro-profile-1',
      request: { customerId: 'cust-user-1', status: RequestStatus.OPEN, quotes: [] },
      pro: { id: 'pro-profile-1', userId: 'pro-user-1' },
    });
    prisma.chatMessage.count.mockResolvedValue(1);

    await expect(
      service.saveMessage('cust-user-1', {
        roomId: 'room-1',
        attachmentUrl: 'data:image/png;base64,AAAA',
        attachmentType: 'IMAGE',
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.saveMessage('cust-user-1', {
        roomId: 'room-1',
        attachmentUrl: '/api/v1/uploads/documents/user-1/id-card.jpg',
        attachmentType: 'IMAGE',
      }),
    ).rejects.toThrow(BadRequestException);

    prisma.chatMessage.create.mockResolvedValue({
      id: 'm-img',
      roomId: 'room-1',
      senderId: 'cust-user-1',
      content: null,
      attachmentUrl: '/uploads/images/ac-photo.jpg',
      attachmentType: 'IMAGE',
      sender: { id: 'cust-user-1', fullName: 'Amine Benali', avatarUrl: null, role: 'CUSTOMER' },
      createdAt: new Date(),
    });

    const dispatch = await service.saveMessageWithDispatch('cust-user-1', {
      roomId: 'room-1',
      attachmentUrl: '/uploads/images/ac-photo.jpg',
      attachmentType: 'IMAGE',
    });
    expect(dispatch.proMessage.sender.fullName).toBe(ANONYMOUS_CLIENT_NAME);
    expect(dispatch.customerMessage.sender.fullName).toBe('Amine Benali');
  });

  it('allows eligible APPROVED pros to initiate rooms and blocks unverified pros or cold customer starts', async () => {
    // Unverified pro rejected
    prisma.proProfile.findUnique.mockResolvedValueOnce({
      id: 'pro-profile-1',
      kycStatus: KycStatus.PENDING,
    });
    await expect(
      service.initiateOrGetRoom('pro-user-1', { requestId: 'req-1' }),
    ).rejects.toThrow(ForbiddenException);

    // Eligible APPROVED pro succeeds
    prisma.proProfile.findUnique.mockResolvedValueOnce({
      id: 'pro-profile-1',
      kycStatus: KycStatus.APPROVED,
    });
    prisma.chatRoom.findUnique.mockResolvedValueOnce(null);
    prisma.serviceRequest.findUnique.mockResolvedValueOnce({ id: 'req-1' });
    matchingService.isProEligibleForRequest.mockResolvedValueOnce(true);
    prisma.chatRoom.upsert.mockResolvedValueOnce(baseRoom({ quoteStatus: null, messagesCount: 0 }));

    const created = await service.initiateOrGetRoom('pro-user-1', { requestId: 'req-1' });
    expect(created.quoteStatus).toBe('NONE');
    expect(created.canMakeOffer).toBe(true);

    // Customer cannot cold-open a room before artisan starts it
    prisma.proProfile.findUnique.mockResolvedValueOnce(null);
    prisma.serviceRequest.findUnique.mockResolvedValueOnce({ id: 'req-1', customerId: 'cust-user-1' });
    prisma.chatRoom.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.initiateOrGetRoom('cust-user-1', { requestId: 'req-1', proId: 'pro-profile-1' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('supports incremental ?after= message fetching and rejects invalid timestamps', async () => {
    prisma.chatRoom.findUnique.mockResolvedValue({
      id: 'room-1',
      proId: 'pro-profile-1',
      request: { customerId: 'cust-user-1', status: RequestStatus.OPEN, quotes: [] },
      pro: { id: 'pro-profile-1', userId: 'pro-user-1' },
    });

    await expect(
      service.getRoomMessages('room-1', 'cust-user-1', 50, 'not-a-date'),
    ).rejects.toThrow(BadRequestException);

    prisma.chatMessage.findMany.mockResolvedValueOnce([]);
    const afterIso = '2026-12-23T12:00:00.000Z';
    const res = await service.getRoomMessages('room-1', 'cust-user-1', 50, afterIso);
    expect(res).toEqual([]);
    expect(prisma.chatMessage.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { roomId: 'room-1', createdAt: { gt: new Date(afterIso) } },
        orderBy: { createdAt: 'asc' },
      }),
    );
  });
});
