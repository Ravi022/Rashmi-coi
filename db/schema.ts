export type UserRole='hr'|'employee';
export type DeclarationStatus='Draft'|'Submitted'|'Reviewed';

export type UserDoc={
 _id:string;
 email:string;
 name:string;
 passwordHash:string;
 role:UserRole;
 active:boolean;
 createdAt:Date;
};

export type SessionDoc={
 _id:string;
 userId: string | null;
 expiresAt:Date;
};

export type LoginAttemptDoc={
 _id:string;
 count:number;
 expiresAt:Date;
};

export type DeclarationDoc={
 _id:string;
 userId:string;
 email:string;
 status:DeclarationStatus;
 data:string;
 createdAt:string;
 updatedAt:string;
 review:string|null;
};

/** Shape returned to the portal UI (matches previous Drizzle camelCase rows). */
export function declarationRow(doc:DeclarationDoc){
 return{
  id:doc._id,
  userId:doc.userId,
  email:doc.email,
  status:doc.status,
  data:doc.data,
  createdAt:doc.createdAt,
  updatedAt:doc.updatedAt,
  review:doc.review,
 };
}
