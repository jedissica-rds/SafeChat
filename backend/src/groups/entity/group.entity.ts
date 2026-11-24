import { randomUUID } from 'crypto';

export class Group {

  private _id: string;
  private _name: string;
  private _users: string[];
  
  
  constructor(users: string[], name: string) {
    this._id = randomUUID();
    this._users = users;
    this._name = name;
  }

  //getters

  get id(): string {
    return this._id;
  }

  get users(): string[] {
    return this._users;
  }

  get name(): string {
    return this._name;
  }


  // setters

  set id(id: string) {
    this._id = id;
  }

  set users(users: string[]) {
    this._users = users;
  }

  set name(name: string) {
    this._name = name;
  }

  // methods

    addUser(userId: string): void {
    if (!this._users.includes(userId)) {
        this._users.push(userId);
        }
    }


    removeUser(userId: string): void {
    const index = this._users.indexOf(userId);
    if (index !== -1) {
        this._users.splice(index, 1);
        }
    }
}